# Sample corpus: 22 Plug Power exhibits from SEC EDGAR

Material contracts Plug Power Inc. (CIK 1093691) filed with the SEC between 1999 and 2026, exactly as EDGAR serves
them (HTML or plain text), with the index row the downloader wrote for each. They are public records and carry no
copyright; the companies, people and figures in them are real. Chosen so a fresh workspace shows the product's
range on a dozen contracts rather than a few hundred:

- equipment leases (Wells Fargo, 2019 and 2021), a sublease, two data-centre purchase and sale agreements with an
  amendment, a distributor agreement with two later amendments (GE Fuel Cell Systems), two transaction agreements
  (Amazon, Wal-Mart), loans and a loan modification (Silicon Valley Bank, Emergent Power), an asset purchase, a
  licence, a registration-rights agreement, a university licence, a development collaboration, and one executive
  agreement so a Person appears as a counterparty.
- the pairs that exercise consolidation: GE Fuel Cell Systems in two spellings, Emergent and Emerging Power,
  Stream U.S. and Stream US Data Centers.

Load them into the dev workspace (needs pandoc on PATH, and the app installed with its S3 variables set):

```sh
node infra/seed-edgar.mjs            # defaults to this folder, --self "Plug Power", from 1999, pay agreements included
```

Each exhibit becomes a contract with the counterparty as a Company (or Person), the filing as a .docx version, and
the clause layer, digest and proposals run on upload when a model is configured. Idempotent: a contract already
loaded (by accession in its summary) is skipped. A full download of a company's exhibits comes from
`edgar-contracts-kit`; pass its folder with `--source`.
