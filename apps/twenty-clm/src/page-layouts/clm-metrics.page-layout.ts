import {
  AggregateOperations,
  ObjectRecordGroupByDateGranularity,
  PageLayoutTabLayoutMode,
  PageLayoutWidgetVerticalListHeightBehavior,
  definePageLayout,
} from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';
import {
  CLM_METRICS_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  MODEL_ACTIVITY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

/** RPT-1: the numbers legal ops asks for, as Twenty's own chart widgets over the CLM objects. */
export default definePageLayout({
  universalIdentifier: CLM_METRICS_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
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
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 0,
            column: 0,
            rowSpan: 2,
            columnSpan: 3,
          },
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier:
              'd125d7e8-729f-4733-a96b-46ad9a840bf9',
            aggregateOperation: AggregateOperations.COUNT,
            description: 'All contracts in the workspace',
          },
        },
        {
          universalIdentifier: 'e448bc79-e126-41f9-925c-e091e7c59afe',
          title: 'Contract value',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.contract,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 0,
            column: 3,
            rowSpan: 2,
            columnSpan: 3,
          },
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier:
              '617ed0a5-9862-473c-8f9c-70eb04092ac1',
            aggregateOperation: AggregateOperations.SUM,
            description: 'Sum of the value field across every contract',
          },
        },
        {
          universalIdentifier: 'd0c31222-de91-485c-8686-e2651dfeeeaf',
          title: 'Obligations',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.obligation,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 0,
            column: 6,
            rowSpan: 2,
            columnSpan: 3,
          },
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier:
              'ae651d2a-f792-4a3b-ae0a-6e61cb1004ea',
            aggregateOperation: AggregateOperations.COUNT,
            description:
              'Notice deadlines, expiries, payments and deliverables',
          },
        },
        {
          universalIdentifier: 'bba86480-92af-40a5-a809-b79508d7ee0b',
          title: 'Approval steps',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.approval,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 0,
            column: 9,
            rowSpan: 2,
            columnSpan: 3,
          },
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier:
              'bb3460f8-e6b6-4458-9520-84ca52fa9f18',
            aggregateOperation: AggregateOperations.COUNT,
            description: 'Every approval step ever requested',
          },
        },
        {
          universalIdentifier: 'b8dd3006-f19a-4260-814a-c83dfbb21bf1',
          title: 'Contracts by status',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.contract,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 2,
            column: 0,
            rowSpan: 4,
            columnSpan: 6,
          },
          configuration: {
            configurationType: 'BAR_CHART',
            layout: 'VERTICAL',
            aggregateFieldMetadataUniversalIdentifier:
              'd125d7e8-729f-4733-a96b-46ad9a840bf9',
            aggregateOperation: AggregateOperations.COUNT,
            primaryAxisGroupByFieldMetadataUniversalIdentifier:
              'c9f0ef7f-8cbd-4a60-b8ea-ac0491a5a380',
            displayDataLabel: true,
          },
        },
        {
          universalIdentifier: 'a11683aa-4bbb-49e8-bdc0-c5543c5448ea',
          title: 'Contracts by type',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.contract,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 2,
            column: 6,
            rowSpan: 4,
            columnSpan: 6,
          },
          configuration: {
            configurationType: 'PIE_CHART',
            aggregateFieldMetadataUniversalIdentifier:
              'd125d7e8-729f-4733-a96b-46ad9a840bf9',
            aggregateOperation: AggregateOperations.COUNT,
            groupByFieldMetadataUniversalIdentifier:
              'a7caf847-d4d5-4642-ba31-4f0f7329b15a',
            displayLegend: true,
            showCenterMetric: true,
          },
        },
        {
          universalIdentifier: '011a0e3b-e196-4d0b-a540-f5edaa2780b5',
          title: 'Deadlines by month',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.obligation,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 6,
            column: 0,
            rowSpan: 4,
            columnSpan: 6,
          },
          configuration: {
            configurationType: 'BAR_CHART',
            layout: 'VERTICAL',
            aggregateFieldMetadataUniversalIdentifier:
              'ae651d2a-f792-4a3b-ae0a-6e61cb1004ea',
            aggregateOperation: AggregateOperations.COUNT,
            primaryAxisGroupByFieldMetadataUniversalIdentifier:
              '937b4de7-ccb1-419c-8ff0-92da21d9a041',
            primaryAxisDateGranularity:
              ObjectRecordGroupByDateGranularity.MONTH,
            secondaryAxisGroupByFieldMetadataUniversalIdentifier:
              'c96b59fb-d927-4ca4-b0c1-af81703db614',
            displayLegend: true,
          },
        },
        {
          universalIdentifier: 'ff4afdcd-91a2-4924-91d6-9f81f586b5a3',
          title: 'Versions by source',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.documentVersion,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 6,
            column: 6,
            rowSpan: 4,
            columnSpan: 6,
          },
          configuration: {
            configurationType: 'BAR_CHART',
            layout: 'VERTICAL',
            aggregateFieldMetadataUniversalIdentifier:
              'da092ce2-566c-41ec-aa25-6f2a505f488f',
            aggregateOperation: AggregateOperations.COUNT,
            primaryAxisGroupByFieldMetadataUniversalIdentifier:
              '29478bce-a5ae-43ec-8459-ccd8e5017406',
            displayDataLabel: true,
          },
        },
        // Clause layer: how much of the repository is structured, and how well.
        {
          universalIdentifier: 'cc111382-37c0-4916-9771-87063dd70b24',
          title: 'Clauses',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.documentClause,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 10,
            column: 0,
            rowSpan: 2,
            columnSpan: 3,
          },
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier:
              '12a58b30-5a84-4536-93b9-bdc87b2b7baf',
            aggregateOperation: AggregateOperations.COUNT,
            description: 'Clauses cut from stored versions',
          },
        },
        {
          universalIdentifier: '6a58894a-6088-4e06-bc16-d9392baee1a4',
          title: 'Versions cut into clauses',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.documentVersion,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 10,
            column: 3,
            rowSpan: 2,
            columnSpan: 3,
          },
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier:
              'd9ebb211-6aad-4b7d-a4c9-c3a6e051e299',
            aggregateOperation: AggregateOperations.PERCENTAGE_NOT_EMPTY,
            description: 'Share of versions with a clause count',
          },
        },
        {
          universalIdentifier: '322472af-e044-4251-a284-46c4d3e9c5f1',
          title: 'Clause coverage',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.documentVersion,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 10,
            column: 6,
            rowSpan: 2,
            columnSpan: 3,
          },
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier:
              '3572eba2-963d-40e0-8ab1-4ba646b62122',
            aggregateOperation: AggregateOperations.AVG,
            description:
              "Average share of a version's text inside a clause (1 = all of it)",
          },
        },
        {
          universalIdentifier: '5f2ad340-b7ea-4934-ae85-7355534654a7',
          title: 'Facts read',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.documentEntity,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 10,
            column: 9,
            rowSpan: 2,
            columnSpan: 3,
          },
          configuration: {
            configurationType: 'AGGREGATE_CHART',
            aggregateFieldMetadataUniversalIdentifier:
              'a5d18a89-3763-4ba7-bdc9-3d21dbcf2a62',
            aggregateOperation: AggregateOperations.COUNT,
            description:
              'Parties, dates, amounts, durations, defined terms, governing law',
          },
        },
        {
          universalIdentifier: '2d4cc2a9-122d-45f6-954f-fe7eef43ac31',
          title: 'Clauses by type',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.documentClause,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 12,
            column: 0,
            rowSpan: 4,
            columnSpan: 6,
          },
          configuration: {
            configurationType: 'BAR_CHART',
            layout: 'VERTICAL',
            aggregateFieldMetadataUniversalIdentifier:
              '12a58b30-5a84-4536-93b9-bdc87b2b7baf',
            aggregateOperation: AggregateOperations.COUNT,
            primaryAxisGroupByFieldMetadataUniversalIdentifier:
              '6c4b65e2-9860-4514-884c-3c295421d0fd',
            displayDataLabel: true,
          },
        },
        {
          universalIdentifier: '66ecb886-5277-4704-8db4-376cd42c43de',
          title: 'Clause types by source',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.documentClause,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 12,
            column: 6,
            rowSpan: 4,
            columnSpan: 3,
          },
          configuration: {
            configurationType: 'PIE_CHART',
            aggregateFieldMetadataUniversalIdentifier:
              '12a58b30-5a84-4536-93b9-bdc87b2b7baf',
            aggregateOperation: AggregateOperations.COUNT,
            groupByFieldMetadataUniversalIdentifier:
              '30b5df97-17a6-4c53-ba37-a7480b391cdf',
          },
        },
        {
          universalIdentifier: 'b4ae369d-09c7-4be3-be61-24cb08ae556d',
          title: 'Facts by type',
          type: 'GRAPH',
          objectUniversalIdentifier: CLM_OBJECT.documentEntity,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 12,
            column: 9,
            rowSpan: 4,
            columnSpan: 3,
          },
          configuration: {
            configurationType: 'PIE_CHART',
            aggregateFieldMetadataUniversalIdentifier:
              'a5d18a89-3763-4ba7-bdc9-3d21dbcf2a62',
            aggregateOperation: AggregateOperations.COUNT,
            groupByFieldMetadataUniversalIdentifier:
              'ac6d8f49-4df3-4cad-87ef-a02ee641eb22',
          },
        },
        {
          universalIdentifier: '78ac59a2-92a2-4ea1-a795-b1a898b876a7',
          title: 'Latest audit events',
          type: 'RECORD_TABLE',
          objectUniversalIdentifier: CLM_OBJECT.documentEvent,
          position: {
            layoutMode: PageLayoutTabLayoutMode.GRID,
            row: 16,
            column: 0,
            rowSpan: 5,
            columnSpan: 12,
          },
          configuration: {
            configurationType: 'RECORD_TABLE',
            viewUniversalIdentifier: '2b77557d-68da-441f-9038-a78c026e31d9',
            recordLimit: 8,
            isUIEditable: false,
          },
        },
      ],
    },
    {
      universalIdentifier: 'e1128115-f163-45cf-b5dc-90333fea6f47',
      title: 'Model activity',
      position: 1,
      icon: 'IconCpu',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: 'e38954c0-6c88-4839-9478-84de77e4c026',
          title: ' ',
          type: 'FRONT_COMPONENT',
          heightBehavior:
            PageLayoutWidgetVerticalListHeightBehavior.TAB_VIEWPORT,
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              MODEL_ACTIVITY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
  ],
});
