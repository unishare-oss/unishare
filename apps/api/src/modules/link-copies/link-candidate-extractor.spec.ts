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
})
