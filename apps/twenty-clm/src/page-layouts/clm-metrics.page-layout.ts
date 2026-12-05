import { AggregateOperations, ObjectRecordGroupByDateGranularity, PageLayoutTabLayoutMode, definePageLayout } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

/** RPT-1: the numbers legal ops asks for, as Twenty's own chart widgets over the CLM objects. */
export default definePageLayout({
  universalIdentifier: 'd8b89422-2b6d-469b-a851-1d2c2daa2251',
  name: 'CLM metrics',
  // A standalone page with a grid tab: navigation items can point at standalone pages, not dashboards.
  type: 'STANDALONE_PAGE',
  tabs: [
    {
      universalIdentifier: '6efce246-cb68-4a65-94cf-b95e2a3be981',
      title: 'Metrics',
      position: 0,
      icon: 'IconChartBar',
      layoutMode: PageLayoutTabLayoutMode.GRID,
      widgets: [
    {
      universalIdentifier: '2041f4aa-9583-4174-8e3e-f86c89538692',
      title: 'Contracts',
      type: 'GRAPH',
      objectUniversalIdentifier: CLM_OBJECT.contract,
      position: { layoutMode: PageLayoutTabLayoutMode.GRID, row: 0, column: 0, rowSpan: 2, columnSpan: 3 },
      configuration: {
        configurationType: 'AGGREGATE_CHART',
        aggregateFieldMetadataUniversalIdentifier: 'd125d7e8-729f-4733-a96b-46ad9a840bf9',
        aggregateOperation: AggregateOperations.COUNT,
        description: 'All contracts in the workspace',
      },
    },
    {
      universalIdentifier: 'e448bc79-e126-41f9-925c-e091e7c59afe',
      title: 'Contract value',
      type: 'GRAPH',
      objectUniversalIdentifier: CLM_OBJECT.contract,
      position: { layoutMode: PageLayoutTabLayoutMode.GRID, row: 0, column: 3, rowSpan: 2, columnSpan: 3 },
      configuration: {
        configurationType: 'AGGREGATE_CHART',
        aggregateFieldMetadataUniversalIdentifier: '617ed0a5-9862-473c-8f9c-70eb04092ac1',
        aggregateOperation: AggregateOperations.SUM,
        description: 'Sum of the value field across every contract',
      },
    },
    {
      universalIdentifier: 'd0c31222-de91-485c-8686-e2651dfeeeaf',
      title: 'Obligations',
      type: 'GRAPH',
      objectUniversalIdentifier: CLM_OBJECT.obligation,
      position: { layoutMode: PageLayoutTabLayoutMode.GRID, row: 0, column: 6, rowSpan: 2, columnSpan: 3 },
      configuration: {
        configurationType: 'AGGREGATE_CHART',
        aggregateFieldMetadataUniversalIdentifier: 'ae651d2a-f792-4a3b-ae0a-6e61cb1004ea',
        aggregateOperation: AggregateOperations.COUNT,
        description: 'Notice deadlines, expiries, payments and deliverables',
      },
    },
    {
      universalIdentifier: 'bba86480-92af-40a5-a809-b79508d7ee0b',
      title: 'Approval steps',
      type: 'GRAPH',
      objectUniversalIdentifier: CLM_OBJECT.approval,
      position: { layoutMode: PageLayoutTabLayoutMode.GRID, row: 0, column: 9, rowSpan: 2, columnSpan: 3 },
      configuration: {
        configurationType: 'AGGREGATE_CHART',
        aggregateFieldMetadataUniversalIdentifier: 'bb3460f8-e6b6-4458-9520-84ca52fa9f18',
        aggregateOperation: AggregateOperations.COUNT,
        description: 'Every approval step ever requested',
      },
    },
    {
      universalIdentifier: 'b8dd3006-f19a-4260-814a-c83dfbb21bf1',
      title: 'Contracts by status',
      type: 'GRAPH',
      objectUniversalIdentifier: CLM_OBJECT.contract,
      position: { layoutMode: PageLayoutTabLayoutMode.GRID, row: 2, column: 0, rowSpan: 4, columnSpan: 6 },
      configuration: {
        configurationType: 'BAR_CHART',
        layout: 'VERTICAL',
        aggregateFieldMetadataUniversalIdentifier: 'd125d7e8-729f-4733-a96b-46ad9a840bf9',
        aggregateOperation: AggregateOperations.COUNT,
        primaryAxisGroupByFieldMetadataUniversalIdentifier: 'c9f0ef7f-8cbd-4a60-b8ea-ac0491a5a380',
        displayDataLabel: true,
      },
    },
    {
      universalIdentifier: 'a11683aa-4bbb-49e8-bdc0-c5543c5448ea',
      title: 'Contracts by type',
      type: 'GRAPH',
      objectUniversalIdentifier: CLM_OBJECT.contract,
      position: { layoutMode: PageLayoutTabLayoutMode.GRID, row: 2, column: 6, rowSpan: 4, columnSpan: 6 },
      configuration: {
        configurationType: 'PIE_CHART',
        aggregateFieldMetadataUniversalIdentifier: 'd125d7e8-729f-4733-a96b-46ad9a840bf9',
        aggregateOperation: AggregateOperations.COUNT,
        groupByFieldMetadataUniversalIdentifier: 'a7caf847-d4d5-4642-ba31-4f0f7329b15a',
        displayLegend: true,
        showCenterMetric: true,
      },
    },
    {
      universalIdentifier: '011a0e3b-e196-4d0b-a540-f5edaa2780b5',
      title: 'Deadlines by month',
      type: 'GRAPH',
      objectUniversalIdentifier: CLM_OBJECT.obligation,
      position: { layoutMode: PageLayoutTabLayoutMode.GRID, row: 6, column: 0, rowSpan: 4, columnSpan: 6 },
      configuration: {
        configurationType: 'BAR_CHART',
        layout: 'VERTICAL',
        aggregateFieldMetadataUniversalIdentifier: 'ae651d2a-f792-4a3b-ae0a-6e61cb1004ea',
        aggregateOperation: AggregateOperations.COUNT,
        primaryAxisGroupByFieldMetadataUniversalIdentifier: '937b4de7-ccb1-419c-8ff0-92da21d9a041',
        primaryAxisDateGranularity: ObjectRecordGroupByDateGranularity.MONTH,
        secondaryAxisGroupByFieldMetadataUniversalIdentifier: 'c96b59fb-d927-4ca4-b0c1-af81703db614',
        displayLegend: true,
      },
    },
    {
      universalIdentifier: 'ff4afdcd-91a2-4924-91d6-9f81f586b5a3',
      title: 'Versions by source',
      type: 'GRAPH',
      objectUniversalIdentifier: CLM_OBJECT.documentVersion,
      position: { layoutMode: PageLayoutTabLayoutMode.GRID, row: 6, column: 6, rowSpan: 4, columnSpan: 6 },
      configuration: {
        configurationType: 'BAR_CHART',
        layout: 'VERTICAL',
        aggregateFieldMetadataUniversalIdentifier: 'da092ce2-566c-41ec-aa25-6f2a505f488f',
        aggregateOperation: AggregateOperations.COUNT,
        primaryAxisGroupByFieldMetadataUniversalIdentifier: '29478bce-a5ae-43ec-8459-ccd8e5017406',
        displayDataLabel: true,
      },
    },
    {
      universalIdentifier: '78ac59a2-92a2-4ea1-a795-b1a898b876a7',
      title: 'Latest audit events',
      type: 'RECORD_TABLE',
      objectUniversalIdentifier: CLM_OBJECT.documentEvent,
      position: { layoutMode: PageLayoutTabLayoutMode.GRID, row: 10, column: 0, rowSpan: 5, columnSpan: 12 },
      configuration: { configurationType: 'RECORD_TABLE', viewUniversalIdentifier: '2b77557d-68da-441f-9038-a78c026e31d9', recordLimit: 8, isUIEditable: false },
    },
      ],
    },
  ],
});
