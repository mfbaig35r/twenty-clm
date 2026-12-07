import { ViewSortDirection, defineView } from 'twenty-sdk/define';

import { CLM_OBJECT } from 'src/constants/clm-universal-identifiers';

export default defineView({
  universalIdentifier: '2b77557d-68da-441f-9038-a78c026e31d9',
  name: 'Audit log',
  objectUniversalIdentifier: CLM_OBJECT.documentEvent,
  type: 'TABLE',
  icon: 'IconHistory',
  position: 0,
  sorts: [
    {
      universalIdentifier: '4d19481d-7254-4aae-8954-834882ddbd1a',
      fieldMetadataUniversalIdentifier: '89871c2c-a771-4349-9e38-04279f7dbf3b',
      direction: ViewSortDirection.DESC,
    },
  ],
  fields: [
    {
      universalIdentifier: '91a3604b-a32c-46c8-9e96-b30bc2b1cf1e',
      fieldMetadataUniversalIdentifier: '4dae60df-281d-437e-a1f8-79e9cff7e80b',
      position: 0,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: '06243557-10cf-4789-a1ce-108811082873',
      fieldMetadataUniversalIdentifier: '3c94c875-51b8-4dae-8b43-dbf06e72837f',
      position: 1,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '303299d6-a4b0-478e-8a27-15051b58c3a2',
      fieldMetadataUniversalIdentifier: '2d7f3ae3-6c74-4d61-8860-2afda645eb77',
      position: 2,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: 'f8fdd9f5-e184-4ccd-8233-bb0519c46fac',
      fieldMetadataUniversalIdentifier: 'e1087e9a-2208-4636-9e84-b1d5fa95800a',
      position: 3,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'e1be924e-ee9b-4ce1-9a9f-e9955bd6068d',
      fieldMetadataUniversalIdentifier: '29552056-447d-4a99-b160-c3ecbfd636f1',
      position: 4,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '512c1c22-3240-49aa-8a7b-e06549a34390',
      fieldMetadataUniversalIdentifier: 'feffada6-8af1-4ba7-a0de-92f795a0a368',
      position: 5,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'd8708475-b06d-4b9a-ba41-d5ccd10712d8',
      fieldMetadataUniversalIdentifier: '89871c2c-a771-4349-9e38-04279f7dbf3b',
      position: 6,
      isVisible: true,
      size: 90,
    },
    {
      universalIdentifier: '1e882ef4-4026-43ff-8022-49364da2b83c',
      fieldMetadataUniversalIdentifier: '5498037e-f43a-4a09-aa05-27c3c5560f0b',
      position: 7,
      isVisible: true,
      size: 220,
    },
  ],
});
