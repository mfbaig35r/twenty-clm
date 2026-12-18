import { gettingAroundGuide } from 'src/guides/getting-around.guide';
import { requestAContractGuide } from 'src/guides/request-a-contract.guide';
import { approvalsGuide } from 'src/guides/approvals.guide';
import { draftingGuide } from 'src/guides/drafting.guide';
import { versionsGuide } from 'src/guides/versions.guide';
import { reviewExtractedValuesGuide } from 'src/guides/review-extracted-values.guide';
import { obligationsAndRenewalsGuide } from 'src/guides/obligations-and-renewals.guide';
import { signaturesGuide } from 'src/guides/signatures.guide';
import { setupAndMaintenanceGuide } from 'src/guides/setup-and-maintenance.guide';
import { migrationGuide } from 'src/guides/migration.guide';
import { type Guide } from 'src/types/guide';

/** Every how-to guide, in the order a newcomer would read them. */
export const ALL_GUIDES: Guide[] = [
  gettingAroundGuide,
  requestAContractGuide,
  approvalsGuide,
  draftingGuide,
  versionsGuide,
  reviewExtractedValuesGuide,
  obligationsAndRenewalsGuide,
  signaturesGuide,
  setupAndMaintenanceGuide,
  migrationGuide,
];
