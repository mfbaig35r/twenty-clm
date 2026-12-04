import { useEffect, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineFrontComponent } from 'twenty-sdk/define';
import { AppPath, enqueueSnackbar, navigate } from 'twenty-sdk/front-component';
import { Callout } from 'twenty-ui/components/feedback';
import { IconSend } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

type ContractType = 'NDA' | 'MSA' | 'SOW' | 'SAAS' | 'VENDOR' | 'EMPLOYMENT' | 'LICENSE' | 'LEASE' | 'OTHER';
const TYPES: [ContractType, string][] = [['NDA', 'NDA'], ['MSA', 'Master services agreement'], ['SOW', 'Statement of work'], ['SAAS', 'SaaS subscription'], ['VENDOR', 'Vendor / supplier'], ['EMPLOYMENT', 'Employment'], ['LICENSE', 'Licence'], ['LEASE', 'Lease'], ['OTHER', 'Other']];
const CURRENCIES = ['GBP', 'USD', 'EUR'];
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
      <label style={label}>Contract type<select style={field} value={contractType} onChange={(e) => setContractType(e.target.value as ContractType)}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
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
  universalIdentifier: '81b397da-a4c7-463d-81ac-1e6355aff63d',
  name: 'contract-request-form',
  description: 'Intake form that creates a contract request and hands it to triage',
  component: ContractRequestForm,
});
