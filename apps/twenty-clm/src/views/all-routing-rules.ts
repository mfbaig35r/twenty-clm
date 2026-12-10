import { defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: '9c731b41-202d-4129-906d-533639fcdbdc',
  name: 'Routing rules',
  objectUniversalIdentifier: CLM_OBJECT.routingRule,
  type: 'TABLE',
  icon: 'IconTable',
  position: 0,
  fields: [
    {
      universalIdentifier: 'b140433f-2309-431e-bab6-6bb50727b616',
      fieldMetadataUniversalIdentifier: '34430e79-7ebc-4f75-8d1e-3bd60ab9d10b',
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '5c87a903-cf70-4ffd-904e-df7e7ce26468',
      fieldMetadataUniversalIdentifier: '6e218057-1cdd-40f9-b089-f6a8acb09e29',
      position: 1,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '916f53a2-5946-4775-85c5-16f5068ffd8b',
      fieldMetadataUniversalIdentifier: '1a3950cf-f918-4857-a831-07d5a62d3402',
      position: 2,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: 'c8e6a9bd-3c34-4c78-a864-d538a58dfb8a',
      fieldMetadataUniversalIdentifier: '15d0d10a-2610-422b-a4ce-cb70aeb788c9',
      position: 3,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '4e70673e-6ebc-4e5a-ab2a-30f656ccd814',
      fieldMetadataUniversalIdentifier: '5b312c8f-879a-4b06-a7eb-55baceda742b',
      position: 4,
      isVisible: true,
      size: 90,
    },
    {
      universalIdentifier: '775f9bf7-9027-476e-968d-6f5f20199662',
      fieldMetadataUniversalIdentifier: '0c32b9a0-fd45-4e74-a2c1-9f54a135eb07',
      position: 5,
      isVisible: true,
      size: 90,
    },
    {
      universalIdentifier: '8024ebc8-bf37-4776-857b-fa551f9aa099',
      fieldMetadataUniversalIdentifier: 'ccc7a8bf-b0ef-4f94-a003-aa7579327fd7',
      position: 6,
      isVisible: true,
      size: 240,
    },
  ],
});
