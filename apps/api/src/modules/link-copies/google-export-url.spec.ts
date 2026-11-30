import { googleExportUrl } from './google-export-url'

describe('googleExportUrl', () => {
  it.each([
    [
      'https://docs.google.com/document/d/AbC_-09/edit?usp=sharing#heading',
      'https://docs.google.com/document/d/AbC_-09/export?format=pdf',
    ],
    [
      'https://docs.google.com/presentation/d/Slides_1/edit',
      'https://docs.google.com/presentation/d/Slides_1/export/pdf',
    ],
    [
      'https://docs.google.com/spreadsheets/d/Sheet_1',
      'https://docs.google.com/spreadsheets/d/Sheet_1/export?format=xlsx',
    ],
    [
      'https://drive.google.com/file/d/Drive-1/view',
      'https://drive.google.com/uc?export=download&id=Drive-1',
    ],
    [
      'https://drive.google.com/open?id=Drive-1&usp=sharing',
      'https://drive.google.com/uc?export=download&id=Drive-1',
    ],
    [
      'http://docs.google.com:8080/document/u/0/d/Doc_1/edit',
      'https://docs.google.com/document/d/Doc_1/export?format=pdf',
    ],
    [
      'https://docs.google.com:8443/presentation/u/12/d/Slides_1/edit',
      'https://docs.google.com/presentation/d/Slides_1/export/pdf',
    ],
    [
      'https://docs.google.com/spreadsheets/u/2/d/Sheet_1/edit',
      'https://docs.google.com/spreadsheets/d/Sheet_1/export?format=xlsx',
    ],
    [
      'http://docs.google.com:8080/document/d/Doc_1/edit',
      'https://docs.google.com/document/d/Doc_1/export?format=pdf',
    ],
    [
      'http://drive.google.com:8080/file/d/Drive-1/view',
      'https://drive.google.com/uc?export=download&id=Drive-1',
    ],
  ])('rewrites %s', (shareUrl, exportUrl) => {
    expect(googleExportUrl(shareUrl)).toBe(exportUrl)
  })

  it.each([
    'not a URL',
    'ftp://docs.google.com/document/d/abc/edit',
    'https://user@docs.google.com/document/d/abc/edit',
    'https://docs.google.com.example/document/d/abc/edit',
    'https://docs.google.com/document/d/abc.def/edit',
    'https://docs.google.com/document/d//edit',
    'https://docs.google.com/other?url=docs.google.com/document/d/abc/edit',
    'https://drive.google.com/open?id=abc%2Fdef',
    'https://drive.google.com/open',
    'https://drive.google.com/drive/folders/abc',
    'https://docs.google.com/document/d/e/Published_1/pub',
    'https://docs.google.com/presentation/d/e/Published_1/pub',
    'https://docs.google.com/spreadsheets/d/e/Published_1/pubhtml',
    'https://docs.google.com/document/u/0/d/e/Published_1/pub',
  ])('rejects %s', (url) => {
    expect(googleExportUrl(url)).toBeNull()
  })
})
