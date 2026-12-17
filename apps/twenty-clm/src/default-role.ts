import { defineApplicationRole, SystemPermissionFlag } from 'twenty-sdk/define';

import { STANDARD_OBJECT } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import {
  APP_DISPLAY_NAME,
  DEFAULT_ROLE_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/**
 * What the app's own logic functions and front components may do.
 * Read everything; write only the objects the app manages; never delete.
 * Document Version is app-write-only, so this role is the only writer of versions.
 */
export default defineApplicationRole({
  universalIdentifier: DEFAULT_ROLE_UNIVERSAL_IDENTIFIER,
  label: `${APP_DISPLAY_NAME} function role`,
  description: `${APP_DISPLAY_NAME}: read the CLM objects, companies, people and members; write contracts, versions, obligations, approvals and signature requests; never destroys a record`,
  recordsPermissions: {
    // Read only what the functions and panels touch: the CLM objects, Company, Person and the member directory.
    canReadAllRecords: false,
    canCreateAllRecords: false,
    canUpdateAllRecords: false,
    canSoftDeleteAllRecords: false,
    canDestroyAllRecords: false,
    objects: [
      {
        objectUniversalIdentifier: CLM_OBJECT.contract,
        canReadAllRecords: true,
        canUpdateAllRecords: true,
        canCreateAllRecords: true,
        // A migrated duplicate merged into its kept contract goes to the trash, never destroyed.
        canSoftDeleteAllRecords: true,
      },
      {
        objectUniversalIdentifier: CLM_OBJECT.documentVersion,
        canReadAllRecords: true,
        canUpdateAllRecords: true,
        canCreateAllRecords: true,
      },
      {
        objectUniversalIdentifier: CLM_OBJECT.obligation,
        canReadAllRecords: true,
        canUpdateAllRecords: true,
        canCreateAllRecords: true,
      },
      {
        objectUniversalIdentifier: CLM_OBJECT.approval,
        canReadAllRecords: true,
        canUpdateAllRecords: true,
        canCreateAllRecords: true,
      },
      {
        objectUniversalIdentifier: CLM_OBJECT.signatureRequest,
        canReadAllRecords: true,
        canUpdateAllRecords: true,
        canCreateAllRecords: true,
      },
      {
        objectUniversalIdentifier: CLM_OBJECT.template,
        canReadAllRecords: true,
        canUpdateAllRecords: true,
        canCreateAllRecords: true,
      },
      {
        objectUniversalIdentifier: CLM_OBJECT.routingRule,
        canReadAllRecords: true,
        canUpdateAllRecords: true,
        canCreateAllRecords: true,
      },
      {
        objectUniversalIdentifier: CLM_OBJECT.extractionProposal,
        canReadAllRecords: true,
        canUpdateAllRecords: true,
        canCreateAllRecords: true,
      },
      {
        objectUniversalIdentifier: CLM_OBJECT.documentClause,
        canReadAllRecords: true,
        canUpdateAllRecords: true,
        canCreateAllRecords: true,
        canSoftDeleteAllRecords: true,
      },
      {
        objectUniversalIdentifier: CLM_OBJECT.documentEntity,
        canReadAllRecords: true,
        canUpdateAllRecords: true,
        canCreateAllRecords: true,
        canSoftDeleteAllRecords: true,
      },
      // The app creates a Company when an accepted counterparty has none yet. Update and soft delete exist for one
      // reason: a function's default client holds the caller's rights intersected with this role, so without them
      // the consolidation route could neither check that the caller may change a company nor trash a confirmed
      // duplicate under the caller's own permissions. No function edits or trashes a company on its own initiative.
      {
        objectUniversalIdentifier: STANDARD_OBJECT.company.universalIdentifier,
        canReadAllRecords: true,
        canCreateAllRecords: true,
        canUpdateAllRecords: true,
        canSoftDeleteAllRecords: true,
      },
      // ... and a Person when the counterparty is an individual (an employee, an option holder), placed as the counterparty contact. Same reasoning.
      {
        objectUniversalIdentifier: STANDARD_OBJECT.person.universalIdentifier,
        canReadAllRecords: true,
        canCreateAllRecords: true,
        canUpdateAllRecords: true,
        canSoftDeleteAllRecords: true,
      },
      { objectUniversalIdentifier: CLM_OBJECT.matter, canReadAllRecords: true },
      { objectUniversalIdentifier: CLM_OBJECT.clause, canReadAllRecords: true },
      // Members are read to name actors on audit events and to route approvals.
      {
        objectUniversalIdentifier:
          STANDARD_OBJECT.workspaceMember.universalIdentifier,
        canReadAllRecords: true,
      },
      // Append-only: the app may add events but never change or remove them.
      {
        objectUniversalIdentifier: CLM_OBJECT.documentEvent,
        canReadAllRecords: true,
        canUpdateAllRecords: false,
        canCreateAllRecords: true,
      },
      {
        objectUniversalIdentifier: CLM_OBJECT.migrationRun,
        canReadAllRecords: true,
        canUpdateAllRecords: true,
        canCreateAllRecords: true,
      },
      {
        objectUniversalIdentifier: CLM_OBJECT.migrationItem,
        canReadAllRecords: true,
        canUpdateAllRecords: true,
        canCreateAllRecords: true,
      },
    ],
  },
  canBeAssignedToUsers: false,
  canBeAssignedToApiKeys: false,
  // Lets the Setup tab read and write the app's own variables, for members whose role has Workspace Apps.
  permissionFlagUniversalIdentifiers: [SystemPermissionFlag.WORKSPACE_APPS],
});
