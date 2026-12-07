import { useEffect, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineFrontComponent } from 'twenty-sdk/define';
import { AppPath, enqueueSnackbar, navigate } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { Section } from 'twenty-ui/components/layout';
import { IconSend } from 'twenty-ui/icon';
import { Button, Input, Textarea } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { DateField } from 'src/front-components/ui/date-field';
import { FormField } from 'src/front-components/ui/form-field';
import { SelectField } from 'src/front-components/ui/select-field';

type ContractType =
  | 'NDA'
  | 'MSA'
  | 'SOW'
  | 'SAAS'
  | 'VENDOR'
  | 'EMPLOYMENT'
  | 'LICENSE'
  | 'LEASE'
  | 'OTHER';
const TYPES: [ContractType, string][] = [
  ['NDA', 'NDA'],
  ['MSA', 'Master services agreement'],
  ['SOW', 'Statement of work'],
  ['SAAS', 'SaaS subscription'],
  ['VENDOR', 'Vendor / supplier'],
  ['EMPLOYMENT', 'Employment'],
  ['LICENSE', 'Licence'],
  ['LEASE', 'Lease'],
  ['OTHER', 'Other'],
];
const CURRENCIES = ['GBP', 'USD', 'EUR'].map((c) => ({ value: c, label: c }));
const TYPE_ITEMS = TYPES.map(([value, label]) => ({ value, label }));
type Company = { id: string; name: string };

/**
 * INT-1: the intake form. A seat holder describes the need; the record lands in Requested and
 * triage (intake-route) assigns an owner from the Routing Rules. Requesters without a seat come with the phase 3 portal.
 */
const ContractRequestForm = () => {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [contractType, setContractType] = useState<ContractType>('NDA');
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
            companies: {
              __args: {
                ...(companyQuery.trim()
                  ? { filter: { name: { ilike: pattern } } }
                  : {}),
                first: 8,
              },
              edges: { node: { id: true, name: true } },
            },
          });
          setCompanies(
            (found?.edges ?? []).map((e) => ({
              id: e.node.id,
              name: e.node.name ?? '',
            })),
          );
        } catch {
          /* keep previous list */
        }
      })();
    }, 250);
    return () => clearTimeout(handle);
  }, [companyQuery]);

  const submit = async () => {
    if (!title.trim()) {
      await enqueueSnackbar({
        message: 'Give the request a title',
        variant: 'warning',
      });
      return;
    }
    setBusy(true);
    try {
      const amountMicros = amount.trim()
        ? Math.round(Number(amount) * 1_000_000)
        : null;
      const result = await new CoreApiClient().mutation({
        createContract: {
          __args: {
            data: {
              name: title.trim(),
              contractType,
              status: 'REQUESTED',
              summary: summary.trim(),
              ...(counterpartyId ? { counterpartyId } : {}),
              ...(amountMicros !== null && !Number.isNaN(amountMicros)
                ? { value: { amountMicros, currencyCode: currency } }
                : {}),
              ...(effectiveDate ? { effectiveDate } : {}),
              ...(endDate ? { endDate } : {}),
            },
          },
          id: true,
        },
      });
      const id = result.createContract?.id;
      await enqueueSnackbar({
        message: 'Request submitted. Legal will pick it up.',
        variant: 'success',
      });
      if (id)
        await navigate(AppPath.RecordShowPage, {
          objectNameSingular: 'contract',
          objectRecordId: id,
        });
    } catch (e) {
      await enqueueSnackbar({
        message: 'Could not submit the request',
        detailedMessage: (e as Error).message,
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const companyItems = [
    { value: '__none__', label: 'Not in the list yet' },
    ...companies.map((c) => ({ value: c.id, label: c.name })),
  ];

  return (
    <div
      style={{
        maxWidth: 640,
        margin: '0 auto',
        padding: theme.spacing['6'],
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing['5'],
      }}
    >
      <Section.Header
        title="Request a contract"
        description="Tell legal what you need. The request is routed to the right attorney automatically."
      />

      <FormField label="Title">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. NDA with Acme for the data pilot"
        />
      </FormField>

      <FormField label="Contract type">
        <SelectField
          ariaLabel="Contract type"
          value={contractType}
          onValueChange={(v) => setContractType((v ?? 'OTHER') as ContractType)}
          items={TYPE_ITEMS}
        />
      </FormField>

      <FormField
        label="Counterparty"
        description="Search, then pick the company. Leave it if the company is not in Twenty yet."
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: theme.spacing['2'],
          }}
        >
          <Input
            value={companyQuery}
            onChange={(e) => {
              setCompanyQuery(e.target.value);
              setCounterpartyId('');
            }}
            placeholder="Search companies"
            aria-label="Search companies"
          />
          <SelectField
            ariaLabel="Counterparty company"
            value={counterpartyId || '__none__'}
            onValueChange={(v) =>
              setCounterpartyId(!v || v === '__none__' ? '' : v)
            }
            items={companyItems}
          />
        </div>
      </FormField>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '2fr 1fr',
          gap: theme.spacing['3'],
        }}
      >
        <FormField label="Estimated value">
          <Input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
          />
        </FormField>
        <FormField label="Currency">
          <SelectField
            ariaLabel="Currency"
            value={currency}
            onValueChange={(v) => setCurrency(v ?? 'GBP')}
            items={CURRENCIES}
          />
        </FormField>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: theme.spacing['3'],
        }}
      >
        <FormField label="Needed from">
          <DateField
            ariaLabel="Needed from"
            value={effectiveDate || null}
            onValueChange={(d) => setEffectiveDate(d ?? '')}
          />
        </FormField>
        <FormField label="Until">
          <DateField
            ariaLabel="Until"
            value={endDate || null}
            onValueChange={(d) => setEndDate(d ?? '')}
            minDate={effectiveDate || null}
          />
        </FormField>
      </div>

      <FormField label="What is this for?">
        <Textarea
          rows={4}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Business context, deadlines, anything unusual"
        />
      </FormField>

      <div
        style={{
          display: 'flex',
          gap: theme.spacing['3'],
          alignItems: 'center',
        }}
      >
        <Button
          variant="solid"
          color="accent"
          startIcon={<IconSend size={14} />}
          loading={busy}
          onClick={() => void submit()}
        >
          Submit request
        </Button>
        <Text size="xs" color="light">
          You will be taken to the request once it is created.
        </Text>
      </div>

      <Callout
        status="info"
        title="How routing works"
        description="Legal ops keep Routing rules (sidebar). The best match by contract type and value assigns the owner: a specific type beats Any type, then the lowest priority number wins."
        fullWidth
      />
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: '81b397da-a4c7-463d-81ac-1e6355aff63d',
  name: 'contract-request-form',
  description:
    'Intake form that creates a contract request and hands it to triage',
  component: ContractRequestForm,
});
