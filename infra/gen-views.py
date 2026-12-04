"""Rewrite the generated table views, record-page field views and navigation items for the CLM objects.
Keeps the universalIdentifiers the CLI generated; view-field ids are stable through clm-ids.json."""
import json, pathlib, re, uuid
SRC = pathlib.Path("src"); IDS = SRC/"constants"/"clm-ids.json"; ids = json.loads(IDS.read_text())
def uid(k):
    if k not in ids: ids[k] = str(uuid.uuid4())
    return ids[k]
def fid(obj, name): return ids[f"field.{obj}.{name}"]
FILE = {"contract":"contract","documentVersion":"document-version","template":"template","clause":"clause","obligation":"obligation","approval":"approval","signatureRequest":"signature-request","matter":"matter"}
TABLE = {  # (field, width)
 "contract":[("name",260),("status",140),("contractType",150),("counterparty",180),("value",120),("effectiveDate",120),("endDate",120),("noticePeriodDays",110),("owner",150),("matter",150)],
 "documentVersion":[("name",260),("contract",200),("versionNumber",90),("source",140),("authoringSurface",160),("uploadedBy",150),("fileType",100),("sizeBytes",110),("isLocked",90)],
 "template":[("name",240),("contractType",150),("isActive",90),("description",300)],
 "clause":[("name",260),("category",180),("riskLevel",110),("isActive",90),("guidanceNotes",300)],
 "obligation":[("name",260),("contract",200),("kind",150),("status",110),("dueDate",120),("owner",150),("recurrence",120)],
 "approval":[("name",220),("contract",200),("documentVersion",180),("step",80),("approver",150),("decision",120),("decidedAt",160)],
 "signatureRequest":[("name",220),("contract",200),("provider",120),("status",120),("sentAt",160),("completedAt",160),("envelopeId",200)],
 "matter":[("name",240),("client",180),("isActive",90),("description",300)],
}
NAV = {"contract":("IconFileText","blue",1),"documentVersion":("IconVersions","gray",2),"obligation":("IconChecklist","orange",3),"approval":("IconCircleCheck","green",4),"signatureRequest":("IconSignature","violet",5),"template":("IconTemplate","sky",6),"clause":("IconArticle","iris",7),"matter":("IconFolder","red",8)}
def view_fields(obj, spec, key_prefix):
    out=[]
    for i,(name,size) in enumerate(spec):
        out.append(f"    {{\n      universalIdentifier: '{uid(f'{key_prefix}.{obj}.{name}')}',\n      fieldMetadataUniversalIdentifier: '{fid(obj,name)}',\n      position: {i},\n      isVisible: true,\n      size: {size},\n    }},\n")
    return "".join(out)
for obj, f in FILE.items():
    # table view
    p = SRC/"views"/f"all-{f}.ts"; s = p.read_text()
    vid = re.search(r"universalIdentifier: '([0-9a-f-]{36})'", s).group(1)
    oid = ids[f"obj.{obj}"]
    label = {"contract":"All contracts","documentVersion":"All versions","template":"Templates","clause":"Clause library","obligation":"All obligations","approval":"All approvals","signatureRequest":"All signature requests","matter":"All matters"}[obj]
    p.write_text(f"import {{ defineView }} from 'twenty-sdk/define';\n\nimport {{ CLM_OBJECT }} from 'src/constants/clm-universal-identifiers';\n\nexport default defineView({{\n  universalIdentifier: '{vid}',\n  name: '{label}',\n  objectUniversalIdentifier: CLM_OBJECT.{obj},\n  type: 'TABLE',\n  icon: 'IconTable',\n  position: 0,\n  fields: [\n{view_fields(obj, TABLE[obj], 'viewfield.table')}  ],\n}});\n")
    # record page fields view: my fields first, then the system ones the CLI listed
    p = SRC/"views"/f"{f}-record-page-fields.ts"; s = p.read_text()
    vid = re.search(r"universalIdentifier: '([0-9a-f-]{36})'", s).group(1)
    sysfields = [m for m in re.findall(r"fieldMetadataUniversalIdentifier: '([0-9a-f-]{36})'", s) if m != ids[f"field.{obj}.name"]]
    mine = [n for n,_ in TABLE[obj]]
    rel_extra = {"contract":["counterpartyContact","template","autoRenew","governingLaw","summary"],"documentVersion":["fileName","storageKey","sha256","note"],"clause":["standardText","fallbackPositions"],"obligation":["description"],"approval":["comment"],"signatureRequest":["documentVersion","signedStorageKey"],"matter":["membersAllowed","membersBlocked"],"template":["storageKey"]}.get(obj,[])
    spec = [(n,200) for n in mine + rel_extra]
    body = view_fields(obj, spec, 'viewfield.page')
    for j,sf in enumerate(sysfields):
        body += f"    {{\n      universalIdentifier: '{uid(f'viewfield.page.{obj}.sys{j}')}',\n      fieldMetadataUniversalIdentifier: '{sf}',\n      position: {len(spec)+j},\n      isVisible: true,\n      size: 200,\n    }},\n"
    p.write_text(f"import {{ defineView }} from 'twenty-sdk/define';\n\nimport {{ CLM_OBJECT }} from 'src/constants/clm-universal-identifiers';\n\nexport default defineView({{\n  universalIdentifier: '{vid}',\n  name: '{f}-record-page-fields',\n  objectUniversalIdentifier: CLM_OBJECT.{obj},\n  type: 'FIELDS_WIDGET',\n  icon: 'IconListDetails',\n  position: 0,\n  fields: [\n{body}  ],\n}});\n")
    # navigation item
    p = SRC/"navigation-menu-items"/f"{f}.ts"; s = p.read_text()
    nid = re.search(r"universalIdentifier: '([0-9a-f-]{36})'", s).group(1)
    icon,color,pos = NAV[obj]
    p.write_text(f"import {{ defineNavigationMenuItem, NavigationMenuItemType }} from 'twenty-sdk/define';\n\nimport {{ CLM_OBJECT }} from 'src/constants/clm-universal-identifiers';\n\nexport default defineNavigationMenuItem({{\n  universalIdentifier: '{nid}',\n  name: '{f}',\n  icon: '{icon}',\n  color: '{color}',\n  position: {pos},\n  type: NavigationMenuItemType.OBJECT,\n  targetObjectUniversalIdentifier: CLM_OBJECT.{obj},\n}});\n")
# kanban board of contracts by status
(SRC/"views"/"contracts-by-status.ts").write_text(f"import {{ defineView }} from 'twenty-sdk/define';\n\nimport {{ CLM_OBJECT }} from 'src/constants/clm-universal-identifiers';\n\nexport default defineView({{\n  universalIdentifier: '{uid('view.contract.kanban')}',\n  name: 'By status',\n  objectUniversalIdentifier: CLM_OBJECT.contract,\n  type: 'KANBAN',\n  icon: 'IconLayoutKanban',\n  position: 1,\n  mainGroupByFieldMetadataUniversalIdentifier: '{fid('contract','status')}',\n  shouldHideEmptyGroups: false,\n  kanbanColumnWidth: 240,\n  groups: [\n{''.join(chr(32)*4 + chr(123) + f" universalIdentifier: '{uid(f'viewgroup.kanban.{s}')}', fieldValue: '{s}', isVisible: {str(s not in ('TERMINATED','EXPIRED')).lower()}, position: {i} " + chr(125) + ',\\n' for i,s in enumerate(['REQUESTED','DRAFT','IN_NEGOTIATION','PENDING_APPROVAL','APPROVED','OUT_FOR_SIGNATURE','SIGNED','ACTIVE','EXPIRING','RENEWED','TERMINATED','EXPIRED']))}  ],\n  fields: [\n{view_fields('contract', [('name',200),('counterparty',200),('value',200),('endDate',200),('owner',200)], 'viewfield.kanban')}  ],\n}});\n")
# renewals due: table of contracts filtered? keep simple: upcoming obligations table sorted by due date
IDS.write_text(json.dumps(ids, indent=2, sort_keys=True)+"\n"); print("views + nav written")
