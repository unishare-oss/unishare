import { extractFileCandidates } from './link-candidate-extractor'
import linkCandidateCases from '@unishare/types/src/link-candidate-cases.json'

describe('extractFileCandidates', () => {
  it.each(linkCandidateCases)(
    'matches shared link case: $name',
    ({ externalUrl, description, hosts, expectedCandidates }) => {
      expect(extractFileCandidates({ externalUrl, description }, hosts)).toEqual(expectedCandidates)
    },
  )

  it('normalises, filters, deduplicates, then takes the first three file links', () => {
    expect(
      extractFileCandidates(
        {
          externalUrl: 'HTTPS://FILES.EXAMPLE.com/a.PDF?utm_source=x#page=2',
          description:
            'https://news.example/a https://files.example.com/a.pdf https://files.example/b.docx https://files.example/c.png https://files.example/d.epub',
        },
        { appHosts: ['unishare.example'], storageHosts: ['bucket.example'] },
      ),
    ).toEqual([
      'https://files.example.com/a.pdf',
      'https://files.example/b.docx',
      'https://files.example/c.png',
    ])
  })

  it('skips app/storage links and non-copyable extensions', () => {
    expect(
      extractFileCandidates(
        {
          description:
            'https://unishare.example/a.pdf https://bucket.example/b.pdf https://host.example/a.svg https://youtube.com/watch?v=1',
        },
        { appHosts: ['unishare.example'], storageHosts: ['bucket.example'] },
      ),
    ).toEqual([])
  })

  it('keeps normalized Google share URLs and skips invalid or unrelated Google links', () => {
    expect(
      extractFileCandidates(
        {
          externalUrl: 'https://drive.google.com/open?id=A_b-3&utm_source=share',
          description: [
            'https://drive.google.com/open?id=A_b-3',
            'https://docs.google.com/document/d/not%2Fvalid/edit',
            'https://docs.google.com/other?url=docs.google.com/document/d/abc/edit',
            'https://docs.google.com/document/d/AbC_1/edit?usp=sharing#heading',
          ].join(' '),
        },
        { appHosts: [], storageHosts: [] },
      ),
    ).toEqual([
      'https://drive.google.com/open?id=A_b-3',
      'https://docs.google.com/document/d/AbC_1/edit?usp=sharing',
    ])
  })

  it('skips published Google pages and keeps the original account-scoped share URL', () => {
    const shareUrl = 'https://docs.google.com/document/u/0/d/Doc_1/edit?usp=sharing'
    expect(
      extractFileCandidates(
        {
          description: [
            'https://docs.google.com/document/d/e/Published_1/pub',
            'https://docs.google.com/presentation/d/e/Published_2/pub',
            'https://docs.google.com/spreadsheets/d/e/Published_3/pubhtml',
            shareUrl,
          ].join(' '),
        },
        { appHosts: [], storageHosts: [] },
      ),
    ).toEqual([shareUrl])
  })
})
