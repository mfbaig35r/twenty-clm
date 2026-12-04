import json, pathlib, uuid, re
SRC = pathlib.Path("src"); IDS = SRC/"constants"/"clm-ids.json"; ids = json.loads(IDS.read_text())
def uid(k):
    if k not in ids: ids[k] = str(uuid.uuid4())
    return ids[k]
RR = "0742ac2a-3e52-430f-b6b4-4efc3a1ac4f2"; RR_NAME = "34430e79-7ebc-4f75-8d1e-3bd60ab9d10b"; FORM_FC = "81b397da-a4c7-463d-81ac-1e6355aff63d"
ids["obj.routingRule"] = RR; ids["field.routingRule.name"] = RR_NAME
TYPES = [("ANY","Any type","gray"),("NDA","NDA","sky"),("MSA","Master services agreement","blue"),("SOW","Statement of work","iris"),("SAAS","SaaS subscription","violet"),("VENDOR","Vendor / supplier","purple"),("EMPLOYMENT","Employment","pink"),("LICENSE","Licence","turquoise"),("LEASE","Lease","mint"),("OTHER","Other","gray")]
opts = "[\n" + "".join(f"        {{ value: '{v}', label: '{l}', position: {i}, color: '{c}' }},\n" for i,(v,l,c) in enumerate(TYPES)) + "      ]"
f = {}
f["objects/routing-rule.ts"] = f"""import {{
  FieldType,
  NumberDataType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT,
  defineObject,
}} from 'twenty-sdk/define';

import {{ CLM_OBJECT }} from 'src/constants/clm-universal-identifiers';

export default defineObject({{
  universalIdentifier: CLM_OBJECT.routingRule,
  nameSingular: 'routingRule',
  namePlural: 'routingRules',
  labelSingular: 'Routing rule',
  labelPlural: 'Routing rules',
  description: 'Who picks up a new contract request. A rule for a specific type beats one for any type; then the lowest priority number wins.',
  icon: 'IconRoute',
  labelIdentifierFieldMetadataUniversalIdentifier: '{RR_NAME}',
  fields: [
    {{ universalIdentifier: '{RR_NAME}', type: FieldType.TEXT, name: 'name', label: 'Name', icon: 'IconAbc' }},
    {{
      universalIdentifier: '{uid("field.routingRule.contractType")}',
      type: FieldType.SELECT,
      name: 'contractType',
      label: 'Contract type',
      icon: 'IconTag',
      defaultValue: "'ANY'",
      options: {opts},
    }},
    {{
      universalIdentifier: '{uid("field.routingRule.minValue")}',
      type: FieldType.NUMBER,
      name: 'minValue',
      label: 'Minimum value',
      description: 'Applies only to requests at or above this contract value (major units). Empty means any value.',
      icon: 'IconCoin',
      defaultValue: null,
      isNullable: true,
      universalSettings: {{ dataType: NumberDataType.FLOAT }},
    }},
    {{
      universalIdentifier: '{uid("field.routingRule.priority")}',
      type: FieldType.NUMBER,
      name: 'priority',
      label: 'Priority',
      description: 'Lower runs first',
      icon: 'IconSortAscending',
      defaultValue: 100,
      universalSettings: {{ dataType: NumberDataType.INT }},
    }},
    {{ universalIdentifier: '{uid("field.routingRule.isActive")}', type: FieldType.BOOLEAN, name: 'isActive', label: 'Active', icon: 'IconToggleRight', defaultValue: true }},
    {{ universalIdentifier: '{uid("field.routingRule.notes")}', type: FieldType.TEXT, name: 'notes', label: 'Notes', icon: 'IconNotes', universalSettings: {{ displayedMaxRows: 3 }} }},
    {{
      universalIdentifier: '{uid("field.routingRule.assignee")}',
      type: FieldType.RELATION,
      name: 'assignee',
      label: 'Assign to',
      icon: 'IconUserCircle',
      relationTargetObjectMetadataUniversalIdentifier: STANDARD_OBJECT.workspaceMember.universalIdentifier,
      relationTargetFieldMetadataUniversalIdentifier: '{uid("field.workspaceMember.routingRules")}',
      universalSettings: {{ relationType: RelationType.MANY_TO_ONE, onDelete: OnDeleteAction.SET_NULL, joinColumnName: 'assigneeId' }},
    }},
  ],
}});
"""
f["fields/routing-rules-on-workspace-member.field.ts"] = f"""import {{ FieldType, RelationType, STANDARD_OBJECT, defineField }} from 'twenty-sdk/define';

import {{ CLM_OBJECT }} from 'src/constants/clm-universal-identifiers';

export default defineField({{
  universalIdentifier: '{uid("field.workspaceMember.routingRules")}',
  objectUniversalIdentifier: STANDARD_OBJECT.workspaceMember.universalIdentifier,
  type: FieldType.RELATION,
  name: 'routingRules',
  label: 'Routing rules',
  icon: 'IconRoute',
  relationTargetObjectMetadataUniversalIdentifier: CLM_OBJECT.routingRule,
  relationTargetFieldMetadataUniversalIdentifier: '{uid("field.routingRule.assignee")}',
  universalSettings: {{ relationType: RelationType.ONE_TO_MANY }},
}});
"""
def vf(keyp, obj, names, start=0):
    return "".join(f"    {{\n      universalIdentifier: '{uid(f'{keyp}.{obj}.{n}')}',\n      fieldMetadataUniversalIdentifier: '{ids[f'field.{obj}.{n}']}',\n      position: {start+i},\n      isVisible: true,\n      size: {w},\n    }},\n" for i,(n,w) in enumerate(names))
f["views/all-routing-rule.ts"] = f"""import {{ defineView }} from 'twenty-sdk/define';

import {{ CLM_OBJECT }} from 'src/constants/clm-universal-identifiers';

export default defineView({{
  universalIdentifier: '9c731b41-202d-4129-906d-533639fcdbdc',
  name: 'Routing rules',
  objectUniversalIdentifier: CLM_OBJECT.routingRule,
  type: 'TABLE',
  icon: 'IconTable',
  position: 0,
  fields: [
{vf('viewfield.table','routingRule',[('name',220),('contractType',160),('minValue',120),('assignee',160),('priority',90),('isActive',90),('notes',240)])}  ],
}});
"""
s_old = (SRC/"views/routing-rule-record-page-fields.ts").read_text()
vid = re.search(r"universalIdentifier: '([0-9a-f-]{36})'", s_old).group(1)
sysf = [m for m in re.findall(r"fieldMetadataUniversalIdentifier: '([0-9a-f-]{36})'", s_old) if m != RR_NAME]
mine = [('name',200),('contractType',200),('minValue',200),('assignee',200),('priority',200),('isActive',200),('notes',200)]
body = vf('viewfield.page','routingRule',mine) + "".join(f"    {{\n      universalIdentifier: '{uid(f'viewfield.page.routingRule.sys{j}')}',\n      fieldMetadataUniversalIdentifier: '{sf}',\n      position: {len(mine)+j},\n      isVisible: true,\n      size: 200,\n    }},\n" for j,sf in enumerate(sysf))
f["views/routing-rule-record-page-fields.ts"] = f"import {{ defineView }} from 'twenty-sdk/define';\n\nimport {{ CLM_OBJECT }} from 'src/constants/clm-universal-identifiers';\n\nexport default defineView({{\n  universalIdentifier: '{vid}',\n  name: 'routing-rule-record-page-fields',\n  objectUniversalIdentifier: CLM_OBJECT.routingRule,\n  type: 'FIELDS_WIDGET',\n  icon: 'IconListDetails',\n  position: 0,\n  fields: [\n{body}  ],\n}});\n"
f["navigation-menu-items/routing-rule.ts"] = """import { defineNavigationMenuItem, NavigationMenuItemType } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: 'a49c36e4-b51c-4381-ae8f-887199157fab',
  name: 'routing-rule',
  icon: 'IconRoute',
  color: 'gray',
  position: 9,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: CLM_OBJECT.routingRule,
});
"""
f["types/routing-rule-candidate.ts"] = """export type RoutingRuleCandidate = {
  id: string;
  contractType: string | null;
  minValue: number | null;
  priority: number | null;
  isActive: boolean | null;
  assigneeId: string | null;
};
"""
f["utils/match-routing-rule.util.ts"] = """import { type RoutingRuleCandidate } from 'src/types/routing-rule-candidate';

type RequestShape = { contractType: string | null; valueMajor: number | null };

/**
 * Pick the rule that should own a new request: active with an assignee, type matches (exact beats ANY),
 * value at or above the rule's minimum, then the lowest priority number. Null when nothing applies.
 */
export const matchRoutingRule = (rules: RoutingRuleCandidate[], request: RequestShape): RoutingRuleCandidate | null => {
  const isSpecific = (rule: RoutingRuleCandidate) => !!rule.contractType && rule.contractType !== 'ANY';
  const applicable = rules.filter((rule) => {
    if (rule.isActive === false || !rule.assigneeId) return false;
    const typeOk = !isSpecific(rule) || rule.contractType === request.contractType;
    const valueOk = rule.minValue === null || rule.minValue === undefined || (request.valueMajor ?? 0) >= rule.minValue;
    return typeOk && valueOk;
  });
  applicable.sort((a, b) => Number(isSpecific(b)) - Number(isSpecific(a)) || (a.priority ?? 100) - (b.priority ?? 100));
  return applicable[0] ?? null;
};
"""
f["utils/__tests__/match-routing-rule.util.spec.ts"] = """import { describe, expect, it } from 'vitest';

import { type RoutingRuleCandidate } from 'src/types/routing-rule-candidate';
import { matchRoutingRule } from 'src/utils/match-routing-rule.util';

const rule = (over: Partial<RoutingRuleCandidate>): RoutingRuleCandidate => ({ id: 'r', contractType: 'ANY', minValue: null, priority: 100, isActive: true, assigneeId: 'm', ...over });

describe('matchRoutingRule', () => {
  it('prefers a rule for the exact type over an any-type rule, regardless of priority', () => {
    const any = rule({ id: 'any', priority: 1 });
    const nda = rule({ id: 'nda', contractType: 'NDA', priority: 50 });
    expect(matchRoutingRule([any, nda], { contractType: 'NDA', valueMajor: null })?.id).toBe('nda');
    expect(matchRoutingRule([any, nda], { contractType: 'MSA', valueMajor: null })?.id).toBe('any');
  });

  it('respects minimum value and priority', () => {
    const small = rule({ id: 'small', priority: 10 });
    const big = rule({ id: 'big', minValue: 100000, priority: 1 });
    expect(matchRoutingRule([small, big], { contractType: 'MSA', valueMajor: 50000 })?.id).toBe('small');
    expect(matchRoutingRule([small, big], { contractType: 'MSA', valueMajor: 250000 })?.id).toBe('big');
  });

  it('ignores inactive rules and rules without an assignee', () => {
    expect(matchRoutingRule([rule({ isActive: false }), rule({ assigneeId: null })], { contractType: 'NDA', valueMajor: null })).toBeNull();
  });
});
"""
f["logic-functions/intake-route.logic-function.ts"] = """import { defineLogicFunction } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { type RoutingRuleCandidate } from 'src/types/routing-rule-candidate';
import { matchRoutingRule } from 'src/utils/match-routing-rule.util';
import { routeBody } from 'src/utils/route-body.util';

type CreatedEvent = { recordId?: string; properties?: { after?: { id?: string } } };
type RouteInput = { contractId?: string };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/**
 * INT-3 triage. Runs when a contract is created (and on demand at POST /s/intake/route).
 * If the request has no owner yet, the best active Routing Rule assigns one. Never overrides a chosen owner.
 */
const handler = async (event: unknown) => {
  const asEvent = event as CreatedEvent;
  const contractId = asEvent.recordId ?? asEvent.properties?.after?.id ?? routeBody<RouteInput>(event).contractId;
  if (!contractId) return json({ error: 'contractId is required' }, 400);

  const client = new CoreApiClient({ runAs: 'application' });
  const { contract } = await client.query({
    contract: { __args: { filter: { id: { eq: contractId } } }, id: true, name: true, contractType: true, ownerId: true, value: { amountMicros: true } },
  });
  if (!contract) return json({ error: 'Contract not found' }, 404);
  if (contract.ownerId) return { contractId, routed: false, reason: 'owner already set', ownerId: contract.ownerId };

  const { routingRules } = await client.query({
    routingRules: { __args: { filter: { isActive: { eq: true } }, first: 200 }, edges: { node: { id: true, contractType: true, minValue: true, priority: true, isActive: true, assigneeId: true } } },
  });
  const valueMajor = contract.value?.amountMicros ? Number(contract.value.amountMicros) / 1_000_000 : null;
  const rule = matchRoutingRule((routingRules?.edges ?? []).map((e) => e.node as RoutingRuleCandidate), { contractType: contract.contractType ?? null, valueMajor });
  if (!rule?.assigneeId) return { contractId, routed: false, reason: 'no matching routing rule' };

  await client.mutation({ updateContract: { __args: { id: contractId, data: { ownerId: rule.assigneeId } }, id: true } });

  return { contractId, routed: true, ruleId: rule.id, ownerId: rule.assigneeId };
};

export default defineLogicFunction({
  universalIdentifier: '__LF_ID__',
  name: 'intake-route',
  description: 'Assign an owner to a new contract request from the Routing Rules',
  timeoutSeconds: 30,
  handler,
  eventTriggerSettings: { on: 'recordEvent', objectUniversalIdentifier: CLM_OBJECT.contract, action: 'created' },
  httpRouteTriggerSettings: { path: '/intake/route', httpMethod: 'POST', isAuthRequired: true },
});
""".replace("__LF_ID__", uid("lf.intake-route"))
f["front-components/contract-request-form.tsx"] = """import { useEffect, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineFrontComponent } from 'twenty-sdk/define';
import { AppPath, enqueueSnackbar, navigate } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconSend } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

const TYPES: [string, string][] = [['NDA', 'NDA'], ['MSA', 'Master services agreement'], ['SOW', 'Statement of work'], ['SAAS', 'SaaS subscription'], ['VENDOR', 'Vendor / supplier'], ['EMPLOYMENT', 'Employment'], ['LICENSE', 'Licence'], ['LEASE', 'Lease'], ['OTHER', 'Other']];
const CURRENCIES = ['GBP', 'USD', 'EUR'];
type Company = { id: string; name: string };

/**
 * INT-1: the intake form. A seat holder describes the need; the record lands in Requested and
 * triage (intake-route) assigns an owner from the Routing Rules. Requesters without a seat come with the phase 3 portal.
 */
const ContractRequestForm = () => {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [contractType, setContractType] = useState('NDA');
  const [companyQuery, setCompanyQuery] = useState('');
  const [companies, setCompanies] = useState<Company[]>([]);
  const [counterpartyId, setCounterpartyId] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('GBP');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const handle = setTimeout(() => {
      void (async () => {
        try {
          const pattern = `%${companyQuery.trim()}%`;
          const { companies: found } = await new CoreApiClient().query({
            companies: { __args: { ...(companyQuery.trim() ? { filter: { name: { ilike: pattern } } } : {}), first: 8 }, edges: { node: { id: true, name: true } } },
          });
          setCompanies((found?.edges ?? []).map((e) => ({ id: e.node.id, name: e.node.name ?? '' })));
        } catch { /* keep previous list */ }
      })();
    }, 250);
    return () => clearTimeout(handle);
  }, [companyQuery]);

  const submit = async () => {
    if (!title.trim()) { await enqueueSnackbar({ message: 'Give the request a title', variant: 'warning' }); return; }
    setBusy(true);
    try {
      const amountMicros = amount.trim() ? Math.round(Number(amount) * 1_000_000) : null;
      const result = await new CoreApiClient().mutation({
        createContract: {
          __args: {
            data: {
              name: title.trim(), contractType, status: 'REQUESTED', summary: summary.trim(),
              ...(counterpartyId ? { counterpartyId } : {}),
              ...(amountMicros !== null && !Number.isNaN(amountMicros) ? { value: { amountMicros, currencyCode: currency } } : {}),
              ...(effectiveDate ? { effectiveDate } : {}), ...(endDate ? { endDate } : {}),
            },
          },
          id: true,
        },
      });
      const id = result.createContract?.id;
      await enqueueSnackbar({ message: 'Request submitted. Legal will pick it up.', variant: 'success' });
      if (id) await navigate(AppPath.RecordShowPage, { objectNameSingular: 'contract', objectRecordId: id });
    } catch (e) {
      await enqueueSnackbar({ message: 'Could not submit the request', detailedMessage: (e as Error).message, variant: 'error' });
    } finally { setBusy(false); }
  };

  const field: React.CSSProperties = { font: 'inherit', padding: '6px 8px', borderRadius: 4, border: `1px solid ${theme.border.color.medium}`, background: theme.background.primary, color: theme.font.color.primary, width: '100%', boxSizing: 'border-box' };
  const label: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 500 };

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: theme.spacing['6'], display: 'flex', flexDirection: 'column', gap: theme.spacing['4'] }}>
      <div>
        <Text size="lg" weight="medium">Request a contract</Text>
        <Text color="light">Tell legal what you need. The request is routed to the right attorney automatically.</Text>
      </div>
      <label style={label}>Title<input style={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. NDA with Acme for the data pilot" /></label>
      <label style={label}>Contract type<select style={field} value={contractType} onChange={(e) => setContractType(e.target.value)}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label style={label}>Counterparty
        <input style={field} value={companyQuery} onChange={(e) => { setCompanyQuery(e.target.value); setCounterpartyId(''); }} placeholder="Search companies" />
        <select style={field} value={counterpartyId} onChange={(e) => setCounterpartyId(e.target.value)} aria-label="Counterparty company">
          <option value="">Not in the list yet</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: theme.spacing['2'] }}>
        <label style={label}>Estimated value<input style={field} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></label>
        <label style={label}>Currency<select style={field} value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: theme.spacing['2'] }}>
        <label style={label}>Needed from<input style={field} type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} /></label>
        <label style={label}>Until<input style={field} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></label>
      </div>
      <label style={label}>What is this for?<textarea style={{ ...field, minHeight: 90 }} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Business context, deadlines, anything unusual" /></label>
      <div style={{ display: 'flex', gap: theme.spacing['2'], alignItems: 'center' }}>
        <Button variant="solid" color="accent" startIcon={<IconSend size={14} />} loading={busy} onClick={() => void submit()}>Submit request</Button>
        <Text size="xs" color="light">You will be taken to the request once it is created.</Text>
      </div>
      <Callout status="info" title="How routing works" description="Legal ops keep Routing rules (sidebar). The best match by contract type and value assigns the owner: a specific type beats Any type, then the lowest priority number wins." fullWidth />
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: '__FORM_FC__',
  name: 'contract-request-form',
  description: 'Intake form that creates a contract request and hands it to triage',
  component: ContractRequestForm,
});
""".replace("__FORM_FC__", FORM_FC)
f["page-layouts/request-contract.page-layout.ts"] = f"""import {{ definePageLayout, PageLayoutTabLayoutMode, PageLayoutWidgetVerticalListHeightBehavior }} from 'twenty-sdk/define';

const CONTRACT_REQUEST_FORM_UNIVERSAL_IDENTIFIER = '{FORM_FC}';

export default definePageLayout({{
  universalIdentifier: '{uid("layout.request-contract")}',
  name: 'Request a contract',
  type: 'STANDALONE_PAGE',
  tabs: [
    {{
      universalIdentifier: '{uid("layout.request-contract.tab")}',
      title: 'Request',
      position: 0,
      icon: 'IconFilePlus',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {{
          universalIdentifier: '{uid("layout.request-contract.widget")}',
          title: ' ',
          type: 'FRONT_COMPONENT',
          heightBehavior: PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {{ configurationType: 'FRONT_COMPONENT', frontComponentUniversalIdentifier: CONTRACT_REQUEST_FORM_UNIVERSAL_IDENTIFIER }},
        }},
      ],
    }},
  ],
}});
"""
f["navigation-menu-items/request-contract.navigation-menu-item.ts"] = f"""import {{ defineNavigationMenuItem, NavigationMenuItemType }} from 'twenty-sdk/define';

export default defineNavigationMenuItem({{
  universalIdentifier: '{uid("nav.request-contract")}',
  name: 'Request a contract',
  icon: 'IconFilePlus',
  color: 'blue',
  position: 0,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  pageLayoutUniversalIdentifier: '{ids["layout.request-contract"]}',
}});
"""
for rel, content in f.items():
    p = SRC/rel; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(content)
p = SRC/"default-role.ts"; s = p.read_text()
if "routingRule" not in s:
    s = s.replace("      { objectUniversalIdentifier: CLM_OBJECT.template, canUpdateAllRecords: true, canCreateAllRecords: true },", "      { objectUniversalIdentifier: CLM_OBJECT.template, canUpdateAllRecords: true, canCreateAllRecords: true },\n      { objectUniversalIdentifier: CLM_OBJECT.routingRule, canUpdateAllRecords: true, canCreateAllRecords: true },")
    p.write_text(s)
IDS.write_text(json.dumps(ids, indent=2, sort_keys=True)+"\n"); print("intake written", len(f))
