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

import { CONTRACT_REQUEST_FORM_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { DateField } from 'src/front-components/ui/date-field';
import { FormField } from 'src/front-components/ui/form-field';
import { PanelRoot } from 'src/front-components/ui/panel-root';
import { SelectField } from 'src/front-components/ui/select-field';
import { routeErrorMessage } from 'src/front-components/utils/route-error-message.util';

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

/** A positive number with up to two decimals, or empty. */
const amountError = (amount: string): string | undefined => {
  const trimmed = amount.trim();
  if (!trimmed) return undefined;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed))
    return 'Enter a number such as 12000 or 12000.50';
  return undefined;
};

/**
 * INT-1: the intake form. A seat holder describes the need; the record lands in Requested and
 * triage (intake-route) assigns an owner from the Routing Rules. Requesters without a seat come with the phase 3 portal.
 */
const ContractRequestForm = () => {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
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

  // Validation is shown once the field has been visited, so an empty form does not open covered in red.
  const titleError =
    titleTouched && !title.trim() ? 'Give the request a title' : undefined;
  const valueError = amountError(amount);
  const valid = title.trim() !== '' && valueError === undefined;

  const submit = async () => {
    if (!valid) return;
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
              ...(amountMicros !== null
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
        detailedMessage: routeErrorMessage(e),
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
  // Pairs sit side by side when there is room and stack in a narrow widget.
  const pair = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: theme.spacing['3'],
  } as const;

  return (
    <PanelRoot variant="form">
      <Section.Header
        title="Request a contract"
        description="Tell legal what you need. The request is routed to the right attorney automatically."
      />

      <FormField label="Title" error={titleError}>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => setTitleTouched(true)}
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
        <div style={{ ...pair, gap: theme.spacing['2'] }}>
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

      <div style={pair}>
        <FormField label="Estimated value" error={valueError}>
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

      <div style={pair}>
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
          flexWrap: 'wrap',
        }}
      >
        <Button
          variant="solid"
          color="accent"
          startIcon={<IconSend size={14} />}
          loading={busy}
          disabled={busy || !valid}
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
    </PanelRoot>
  );
};

export default defineFrontComponent({
  universalIdentifier: CONTRACT_REQUEST_FORM_UNIVERSAL_IDENTIFIER,
  name: 'contract-request-form',
  description:
    'Intake form that creates a contract request and hands it to triage',
  component: ContractRequestForm,
});
