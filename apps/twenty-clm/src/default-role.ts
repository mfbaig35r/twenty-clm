import { defineApplicationRole, SystemPermissionFlag } from 'twenty-sdk/define';

import { STANDARD_OBJECT } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import { APP_DISPLAY_NAME, DEFAULT_ROLE_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

/**
 * What the app's own logic functions and front components may do.
 * Read everything; write only the objects the app manages; never delete.
 * Document Version is app-write-only, so this role is the only writer of versions.
 */
export default defineApplicationRole({
  universalIdentifier: DEFAULT_ROLE_UNIVERSAL_IDENTIFIER,
  label: `${APP_DISPLAY_NAME} function role`,
  description: `${APP_DISPLAY_NAME}: read records, write contracts, versions, obligations, approvals and signature requests, no deletes`,
  recordsPermissions: {
    canReadAllRecords: true,
    canCreateAllRecords: false,
    canUpdateAllRecords: false,
    canSoftDeleteAllRecords: false,
    canDestroyAllRecords: false,
    objects: [
      { objectUniversalIdentifier: CLM_OBJECT.contract, canUpdateAllRecords: true, canCreateAllRecords: true },
      { objectUniversalIdentifier: CLM_OBJECT.documentVersion, canUpdateAllRecords: true, canCreateAllRecords: true },
      { objectUniversalIdentifier: CLM_OBJECT.obligation, canUpdateAllRecords: true, canCreateAllRecords: true },
      { objectUniversalIdentifier: CLM_OBJECT.approval, canUpdateAllRecords: true, canCreateAllRecords: true },
      { objectUniversalIdentifier: CLM_OBJECT.signatureRequest, canUpdateAllRecords: true, canCreateAllRecords: true },
      { objectUniversalIdentifier: CLM_OBJECT.template, canUpdateAllRecords: true, canCreateAllRecords: true },
      { objectUniversalIdentifier: CLM_OBJECT.routingRule, canUpdateAllRecords: true, canCreateAllRecords: true },
      { objectUniversalIdentifier: CLM_OBJECT.extractionProposal, canUpdateAllRecords: true, canCreateAllRecords: true },
      { objectUniversalIdentifier: CLM_OBJECT.documentClause, canReadAllRecords: true, canUpdateAllRecords: true, canCreateAllRecords: true, canSoftDeleteAllRecords: true },
      { objectUniversalIdentifier: CLM_OBJECT.documentEntity, canReadAllRecords: true, canUpdateAllRecords: true, canCreateAllRecords: true, canSoftDeleteAllRecords: true },
      // The app may create a Company when an accepted counterparty has none yet; it never edits or removes companies.
      { objectUniversalIdentifier: STANDARD_OBJECT.company.universalIdentifier, canReadAllRecords: true, canCreateAllRecords: true },
      // ... and a Person when the counterparty is an individual (an employee, an option holder), placed as the counterparty contact.
      { objectUniversalIdentifier: STANDARD_OBJECT.person.universalIdentifier, canReadAllRecords: true, canCreateAllRecords: true },
      // Append-only: the app may add events but never change or remove them.
      { objectUniversalIdentifier: CLM_OBJECT.documentEvent, canUpdateAllRecords: false, canCreateAllRecords: true },
    ],
  },
  canBeAssignedToUsers: false,
  canBeAssignedToApiKeys: false,
  // Lets the Setup tab read and write the app's own variables, for members whose role has Workspace Apps.
  permissionFlagUniversalIdentifiers: [SystemPermissionFlag.WORKSPACE_APPS],
});
