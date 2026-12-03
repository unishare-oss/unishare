# [0.45.0](https://github.com/unishare-oss/unishare/compare/v0.44.0...v0.45.0) (2026-12-03)

### Bug Fixes

- **api:** accept only ids and paths as Noto's page context ([cdc9348](https://github.com/unishare-oss/unishare/commit/cdc9348aa81df7b756a4479c27df1674dfb22498))
- **api:** ask Gemini to answer when Noto's lookups run out ([b6c8f6f](https://github.com/unishare-oss/unishare/commit/b6c8f6f85e42a203efaa0c1d1c67f1cc93be061a))
- **api:** close the remaining review findings in Noto's API ([b90a267](https://github.com/unishare-oss/unishare/commit/b90a2670f86edd4d523c20fffaed2b70060c010c))
- **api:** document a surface's answers as a list ([8069f5a](https://github.com/unishare-oss/unishare/commit/8069f5a844aa058544b12a6c32916c668cef8f0c))
- **api:** drop what finishes after Noto stopped waiting, and say how to answer a card ([88eb83a](https://github.com/unishare-oss/unishare/commit/88eb83a27bb54ec9fa8c73339924acc3ddf2943b))
- **api:** give quiz and course-outline generation a user turn the proxy accepts ([a799cc1](https://github.com/unishare-oss/unishare/commit/a799cc19e09ac30cddba221deec985ca282ce08d))
- **api:** handle failures partway through a Noto reply ([53ee5fa](https://github.com/unishare-oss/unishare/commit/53ee5fa99dcd5c37fc57427da13626517e0a209d))
- **api:** keep an edited card on the target it was proposed for ([9a51fb9](https://github.com/unishare-oss/unishare/commit/9a51fb9bd85edb52f6c9d42ebc98101212706934))
- **api:** keep Assistant history valid for Gemini and report actions honestly ([4c50ea7](https://github.com/unishare-oss/unishare/commit/4c50ea755d1a9ec66e5e69b7e11bb666ccaf9841))
- **api:** keep flashcards to the summary, and ask again for a short set ([23e424a](https://github.com/unishare-oss/unishare/commit/23e424a79352e376bace5e0a2cb100be3be8565c))
- **api:** keep Noto's replies, results and daily count right when a save fails ([34436dc](https://github.com/unishare-oss/unishare/commit/34436dc7e0bb84fffd2a8f334229a6d94cb63260))
- **api:** keep the Assistant's limit, actions and history right when requests overlap ([ae64d0a](https://github.com/unishare-oss/unishare/commit/ae64d0af0b8b0dcd11915f08787a1071b038d4cd))
- **api:** let explain_post follow FEATURE_AI_CHAT, like the post AI chat routes ([710fcd0](https://github.com/unishare-oss/unishare/commit/710fcd03897a153ae3ed02d1052a5f6a79045e47))
- **api:** let Noto point again from a saved reply, and keep chat order on rename ([cb3875f](https://github.com/unishare-oss/unishare/commit/cb3875fff976d537180307fc7b6052e5688c5e79))
- **api:** list the student's own courses in Noto, as on My Courses ([0ea62c2](https://github.com/unishare-oss/unishare/commit/0ea62c289f162d69808afd0d61328be5f9993186))
- **api:** make one card at a time for the same thing in Noto ([1adf8bd](https://github.com/unishare-oss/unishare/commit/1adf8bd023740abd8481efc8646d949df7de2bc2))
- **api:** recognise the Gemini SDK's own timeout error so it is retried ([41474f5](https://github.com/unishare-oss/unishare/commit/41474f510a6e44ef0b7f57568a484992b0b011da))
- **api:** refuse a practice quiz the model left empty ([5d83922](https://github.com/unishare-oss/unishare/commit/5d83922fc6c420ced8aa354d4d079523f1e2266f))
- **api:** take Noto's comment and request limits from @unishare/config ([a246ba0](https://github.com/unishare-oss/unishare/commit/a246ba07eab38de93efd257e87ba4a603dde49c1))
- **api:** tell Gemini about cards still waiting for the student ([4ba7ede](https://github.com/unishare-oss/unishare/commit/4ba7ede7dac439e34ecb2816fc27e34aae33c699))
- **api:** use curly quotes in the text of Noto's action cards ([1bb2c1f](https://github.com/unishare-oss/unishare/commit/1bb2c1f5a8dcac7c3ba874e87c28e80eceba81d0))
- **api:** word Noto's reaction card by what Do it will do ([dd2082e](https://github.com/unishare-oss/unishare/commit/dd2082e10850db8c6fc9e67357294f5d96f6dd75))
- **api:** write exam times with a pattern A2UI prints correctly ([1d8256a](https://github.com/unishare-oss/unishare/commit/1d8256a3d6a426eb0aa13502fa9ddafb53af8bdc))
- **api:** write the confirmLabel migration it was meant to have ([70cc260](https://github.com/unishare-oss/unishare/commit/70cc26053e04387751e00ca79b7ecac68f744a84))
- close the edge cases CodeRabbit found in Noto's second and third reviews ([ec7329f](https://github.com/unishare-oss/unishare/commit/ec7329f27b3535730562c0c7b9938df795462455))
- never leave Noto's reply empty ([dc092bd](https://github.com/unishare-oss/unishare/commit/dc092bd7e19b0cc71deda9da087b9b7d08cbab7e))
- **web:** clear Noto's placeholder only for the reply that owns it ([8d669e3](https://github.com/unishare-oss/unishare/commit/8d669e3092113b1a86d59d8f0a3850ca63b0da93))
- **web:** close the remaining review findings in Noto's drawer ([fa54d72](https://github.com/unishare-oss/unishare/commit/fa54d7288eeb323e96810c7679dbf8ead9dbc041))
- **web:** keep each streamed reply in its own bubble under StrictMode ([e81bb5c](https://github.com/unishare-oss/unishare/commit/e81bb5c7b0529cc26cf2a47bd4cf22fd724ddc74))
- **web:** keep Google's search suggestion strip inside Noto's reply ([0cd2cde](https://github.com/unishare-oss/unishare/commit/0cd2cde257be14ed5547887daf52a4a30db594c1))
- **web:** keep Noto on the chat the student picked when requests finish late ([830c7df](https://github.com/unishare-oss/unishare/commit/830c7df234931a835a7c6baae996b7358462936e))
- **web:** load Noto only once opened and survive blocked storage ([345b811](https://github.com/unishare-oss/unishare/commit/345b811a25fa715db0e01529a0124d33289fe3dc))
- **web:** make Noto and the AI composer comfortable on phones ([90ae670](https://github.com/unishare-oss/unishare/commit/90ae67005fa4b98ed9a079b24f9f50a8728ef3b3))
- **web:** make Noto's errors, buttons and spacing read clearly ([dc80eb4](https://github.com/unishare-oss/unishare/commit/dc80eb410edbc30e0ae1c8d7f848ffb61f9f9bab))
- **web:** make Noto's pointing, actions and past chats work as they read ([7bd669b](https://github.com/unishare-oss/unishare/commit/7bd669b98214652faa842ef92b01ec311394115c))
- **web:** point Noto at nav items, not any link to the same page ([2073482](https://github.com/unishare-oss/unishare/commit/207348217f196aae159157c2f9fa7dc072d2950d))
- **web:** render display math whose $$ share a line with the formula ([b5731de](https://github.com/unishare-oss/unishare/commit/b5731debace5c8268cc5e05852d976d26346090e))
- **web:** stop wide replies from scrolling Noto's chat sideways ([9c748cc](https://github.com/unishare-oss/unishare/commit/9c748cce9c44dddf38dcb62aaeeb93ca0aa4e952))
- **web:** turn off a choice that can no longer be answered ([3708661](https://github.com/unishare-oss/unishare/commit/3708661d2baf82132294852423b086b93323cbc8))

### Features

- **api:** add the Assistant chat backend ([3c886ff](https://github.com/unishare-oss/unishare/commit/3c886ff06e6e513006654ffb171c0757f8af74a8))
- **api:** check the Assistant settings at startup ([e3376bf](https://github.com/unishare-oss/unishare/commit/e3376bf1294f31260794b261af7fc7cd204872bf))
- **api:** cut off a stalled summary-model call and try again ([2a460e9](https://github.com/unishare-oss/unishare/commit/2a460e99f412e56caef992149e7f7c19c28a6226))
- **api:** drop a Noto reply that never starts and try it again ([d1a939d](https://github.com/unishare-oss/unishare/commit/d1a939df4c862c04ba38648cfc89db7bf5fa0745))
- **api:** give Noto quizzes, flashcards, choices and exam and course lists ([66dc29b](https://github.com/unishare-oss/unishare/commit/66dc29b3c3506452a8914c929198b732f49e098b))
- **api:** let Noto point at controls on the page and write maths in LaTeX ([3d82e19](https://github.com/unishare-oss/unishare/commit/3d82e198536d05880da15baa03af409a25172093))
- **api:** let Noto search the web with Google Search behind a flag ([87a8f28](https://github.com/unishare-oss/unishare/commit/87a8f2804a0d42e25d2242381c04b649280b64fd))
- **api:** let Noto's tools draw surfaces under a reply ([7d15390](https://github.com/unishare-oss/unishare/commit/7d153909629ee8309f9bbc88ec08e2902f82c158))
- **api:** let students edit Noto's cards, and name each card's button ([13ab277](https://github.com/unishare-oss/unishare/commit/13ab2773ae4592088c6d2db1492f7e2e231ee746))
- **api:** let the Assistant act, with confirmation ([164aaec](https://github.com/unishare-oss/unishare/commit/164aaec205a7f43ae16c37486521e9deb3bdf357))
- **api:** let the Assistant read Unishare ([14f8cae](https://github.com/unishare-oss/unishare/commit/14f8cae592409091a4faf5774947b236d6cc287d))
- **api:** put a reaction's own icon on its confirm button ([56c5048](https://github.com/unishare-oss/unishare/commit/56c504811ddb7139ba5f45ab5cb68c5fe99ed838))
- **api:** stop a slow function hanging Noto's reply, and keep the stream alive ([4554ff3](https://github.com/unishare-oss/unishare/commit/4554ff3a247257aabccb6518e523209b790b9da7))
- **api:** write Noto's flashcards on the server from the post's summary ([3ea002d](https://github.com/unishare-oss/unishare/commit/3ea002d9ebb3ce8630438cdd8bb0bad04d868313))
- **web:** add Noto, the Assistant drawer, to every page except chat ([376d1b2](https://github.com/unishare-oss/unishare/commit/376d1b2c6114491640144d85e20b40f5ee85f6cc))
- **web:** highlight what Noto points at and rename past chats ([13e73a5](https://github.com/unishare-oss/unishare/commit/13e73a5cec7a2ed6e8a927f0a819faaab1844342))
- **web:** let students check an action whose outcome Noto doesn't know ([95caca0](https://github.com/unishare-oss/unishare/commit/95caca0794449d654607912e1317d1db7847996b))
- **web:** show a placeholder while Noto writes a quiz or flashcards ([39a5ab6](https://github.com/unishare-oss/unishare/commit/39a5ab6ae4ccc528b5e6c50ec8fea2c2ef6c8e22))
- **web:** show Noto's quizzes, flashcards, choices and editable cards ([370cda3](https://github.com/unishare-oss/unishare/commit/370cda31c00af0e507888bcd3b31158d01f4b9bd))
- **web:** show the notes Noto consulted as a chip, set apart from its answer ([1c15a84](https://github.com/unishare-oss/unishare/commit/1c15a8481fbae2e92a9ef69946ce407418ab3f6e))
- **web:** show the reaction's own icon on a card's confirm button ([b16636e](https://github.com/unishare-oss/unishare/commit/b16636e5e257bbdb1846747ddb682d4cab5ced87))
- **web:** show the web pages and Google's search suggestions under a searched answer ([73986db](https://github.com/unishare-oss/unishare/commit/73986db1b20a7a2daeb709d51872f89a5f8984ea))
- **web:** stream Assistant replies and keep conversations and actions in a hook ([2843cc9](https://github.com/unishare-oss/unishare/commit/2843cc9975c2bc2f7f6189259ef4f3f1430da94b))

### Reverts

- take web search out of Noto ([6687cae](https://github.com/unishare-oss/unishare/commit/6687caef9a737b7fc570a0d87ebc32e7f205ce54))

# [0.44.0](https://github.com/unishare-oss/unishare/compare/v0.43.0...v0.44.0) (2026-11-30)

### Bug Fixes

- **api:** answer 401 when uniauth refuses the theme sync token ([6bb55ab](https://github.com/unishare-oss/unishare/commit/6bb55ab3ad660b5ee023b653721f83406bce77eb))
- **api:** cap the size of link previews before caching them ([1e3a81c](https://github.com/unishare-oss/unishare/commit/1e3a81c596eff359cfa43acb0e723514338561d0))
- **api:** leave /mcp to its per-account limit ([7b5c6ca](https://github.com/unishare-oss/unishare/commit/7b5c6ca64ba8c8375a478792dd83cc7108584630))
- **api:** rate-limit auth routes per visitor ([8eaf57a](https://github.com/unishare-oss/unishare/commit/8eaf57a90f79e07901839152b558d8c6c644c85e))
- **api:** record the visitor's address in the audit log, not an internal hop ([2cf3740](https://github.com/unishare-oss/unishare/commit/2cf3740aa2ef6e89c61c11cd59a473cfd91c63e3))
- **api:** report every config problem and keep blank variables unset ([10283a3](https://github.com/unishare-oss/unishare/commit/10283a3e0bd5fb0ecb47d2cb5825d62a5d3902c5))
- **web:** count characters as the API does, and enforce limits where they apply ([d3b5f64](https://github.com/unishare-oss/unishare/commit/d3b5f6416147c9e7dd5bbfc3878d397924f98d1d))
- **web:** hide cached link previews when link previews are off ([e2898a9](https://github.com/unishare-oss/unishare/commit/e2898a9c3bfcc61abae813fc38e27b0de0eb3b64))
- **web:** stop syncing the theme after the server answers 401 ([bc8e276](https://github.com/unishare-oss/unishare/commit/bc8e276d87302107a268a8bafcd4d1473efb7d8e))
- **web:** truncate long preview file names and pin the page rail ([#275](https://github.com/unishare-oss/unishare/issues/275)) ([37951bb](https://github.com/unishare-oss/unishare/commit/37951bb535155d7026cd53a7172387e562e87d0b))

### Features

- add @unishare/config, the limits the web and the API share ([967d140](https://github.com/unishare-oss/unishare/commit/967d14029ea4e8d6e954f558d888e96b0bc0c52f))
- **api:** check every environment variable at startup ([89986ef](https://github.com/unishare-oss/unishare/commit/89986efc7b9aa6daf0c8ea901ee6064847fc8978))
- **api:** rate-limit every route per visitor ([ba05a93](https://github.com/unishare-oss/unishare/commit/ba05a9339d88d3b497ac7e8e992ac7fe3c12443a))
- **api:** switch features off with flags, and serve them at GET /api/config ([460d312](https://github.com/unishare-oss/unishare/commit/460d312d2509b1d7590ed215361335c80a1c505f))
- link copies and Reading view for PDF and Word files ([#276](https://github.com/unishare-oss/unishare/issues/276)) ([55b5581](https://github.com/unishare-oss/unishare/commit/55b55817a595a3983a82af218008b6c8a93c82b4))
- **web:** enforce the API's limits in every form ([a42ff6e](https://github.com/unishare-oss/unishare/commit/a42ff6eb2aa251187ed01049e9288601fe5b8a8a))
- **web:** hide features this deployment has switched off ([00cccda](https://github.com/unishare-oss/unishare/commit/00cccdad2a6503129d8576722868f634ee65dfd9))

### Reverts

- undo the dev-dependency group bump ([#274](https://github.com/unishare-oss/unishare/issues/274)) ([e13b7cf](https://github.com/unishare-oss/unishare/commit/e13b7cf1eaf142679ad6e0b099ab1094bdfac0f4))

# [0.43.0](https://github.com/unishare-oss/unishare/compare/v0.42.0...v0.43.0) (2026-11-29)

### Features

- **web:** lift buttons on hover and show pressable cues ([51978ec](https://github.com/unishare-oss/unishare/commit/51978ecc1b3477d9ac02e67e3ae98ff10de2ceeb))
- **web:** show a not-found icon when the feed has no posts ([9530aa7](https://github.com/unishare-oss/unishare/commit/9530aa7c910a1239d8b035adea5ad733c1246ae1))

# [0.42.0](https://github.com/unishare-oss/unishare/compare/v0.41.0...v0.42.0) (2026-11-29)

### Bug Fixes

- **api:** bound link preview cache commands and check entries fully ([4fde20b](https://github.com/unishare-oss/unishare/commit/4fde20b91cfa8fcc6df0a185dde55f432e444c42))

### Features

- **api:** cache link previews in Redis for a day ([d05cf3f](https://github.com/unishare-oss/unishare/commit/d05cf3f8e962c9c8e24b33c657c4c60cd65c9091))

# [0.41.0](https://github.com/unishare-oss/unishare/compare/v0.40.0...v0.41.0) (2026-11-29)

### Bug Fixes

- **api:** accept up to 64 KB of response headers in link previews ([054e52d](https://github.com/unishare-oss/unishare/commit/054e52d5bc1b0b5a64f7680d3a51803f2ef34ce4))
- **api:** read up to 1 MB of a page for its link preview ([2cf8eae](https://github.com/unishare-oss/unishare/commit/2cf8eae0073abe16ccbe8fb4271be6e8c9b23c28))

### Features

- **api:** deliver live notifications to every API pod through Redis ([ab7bdbf](https://github.com/unishare-oss/unishare/commit/ab7bdbf92969700f2d98a81450b275a45ef65c86))

### Performance Improvements

- **api:** save each exam reminder in one insert instead of one per student ([7bff221](https://github.com/unishare-oss/unishare/commit/7bff221880e840b45659e8c63c2070c3810014ba))

# [0.40.0](https://github.com/unishare-oss/unishare/compare/v0.39.0...v0.40.0) (2026-11-29)

### Bug Fixes

- **api:** claim exam reminders before sending and keep going past a failure ([a1805fc](https://github.com/unishare-oss/unishare/commit/a1805fc3309fa593a65998481e188c6599bf253f))
- **api:** close and fail link-preview requests cleanly on broken bodies and bad redirects ([511e3ea](https://github.com/unishare-oss/unishare/commit/511e3ea6537bfc9e79d2afd270e19eacf8fba1c7))
- **api:** let admins publish imported exam timetables ([ec28abb](https://github.com/unishare-oss/unishare/commit/ec28abbc08a7d865201d7cd869b04f7032d27cf8))
- **api:** pin link-preview fetches to checked public addresses and follow redirects safely ([d8aaa5b](https://github.com/unishare-oss/unishare/commit/d8aaa5bddc4c560aa9d5f924dca394e189e4357f))
- **api:** trim notice messages before validating and reject null required fields ([c042558](https://github.com/unishare-oss/unishare/commit/c0425586b5c374f3eef441f04106b389f3d8e9c5))
- **api:** type the link-preview teardown as returning nothing ([a53b6c9](https://github.com/unishare-oss/unishare/commit/a53b6c97fe9d0e7467762fca14194d67331b1162))
- **web:** allow one saved-post change at a time ([de513e2](https://github.com/unishare-oss/unishare/commit/de513e25b13192e6483b8d6ae07e8db7075df563))
- **web:** clear the AI busy notice when either AI feature works again ([a4c8f2e](https://github.com/unishare-oss/unishare/commit/a4c8f2e5629f4027a4b49b99c487b0cee24fd90e))
- **web:** guard the clipboard in Copy link and settle a pressed card under keyboard focus ([fd257a7](https://github.com/unishare-oss/unishare/commit/fd257a7184630fce7c48c79d75deab80295ffe5d))
- **web:** keep a confirmed save showing when the refetch after it fails ([806c434](https://github.com/unishare-oss/unishare/commit/806c4347ff45609a9e07665549f7433a23cdbbd4))
- **web:** keep other readers' notice dismissals and refresh on guest pick ([b28d8a2](https://github.com/unishare-oss/unishare/commit/b28d8a283e6955fd138726652591e1f63a4d2402))
- **web:** keep parentheses inside links found in post descriptions ([2c0a72b](https://github.com/unishare-oss/unishare/commit/2c0a72b30d45ed26f9c9102fb17165759ed77594))
- **web:** re-read the clock in the exam countdown chip ([9890ce4](https://github.com/unishare-oss/unishare/commit/9890ce4b63f77cc4e8558b99ba86f8a7ef6ef2ff))
- **web:** restore the shown saved state when a later change fails ([e80e784](https://github.com/unishare-oss/unishare/commit/e80e7845329d4433b864dddced7a28dd17536115))
- **web:** show loading and load errors on the notices admin page ([138ccfe](https://github.com/unishare-oss/unishare/commit/138ccfe9142229e00f48ca53df8696d90a9ffba2))

### Features

- **api:** add site notices for maintenance and announcements, global or per university ([a9ea189](https://github.com/unishare-oss/unishare/commit/a9ea1895173163aa593e12e10851ef6fa54f3f34))
- **api:** send a second exam reminder within two days of the exam ([ecfbe30](https://github.com/unishare-oss/unishare/commit/ecfbe3067a186e92a192b87ef3ad7407ca79458c))
- **api:** serve link previews for posts to signed-in users ([61266a5](https://github.com/unishare-oss/unishare/commit/61266a52a9a73f43f3f3f4940e5e80a72eb65e69))
- **web:** add a link preview card for posts ([c1a23bd](https://github.com/unishare-oss/unishare/commit/c1a23bd098e06a81a4b50e4cbc8073d998135094))
- **web:** add a right-click menu to feed cards and lift them on hover ([f58268f](https://github.com/unishare-oss/unishare/commit/f58268feef8e9570e5e4fdf85f98aa31bb829d8e))
- **web:** add a saved-post toggle hook and let ReportDialog open from outside ([09fe0f6](https://github.com/unishare-oss/unishare/commit/09fe0f62b3031c5ba64dbfd6887f910772257ec1))
- **web:** add a shared notice component ([d3ad0c9](https://github.com/unishare-oss/unishare/commit/d3ad0c910f8ef773a038f9c3ce2766f8c7c0fcb9))
- **web:** add an admin page to publish, end and delete site notices ([f80763b](https://github.com/unishare-oss/unishare/commit/f80763bf8726330c93c9be702ef8ad77b961c3f5))
- **web:** add an exam countdown chip for exams within three days ([1c7fc8c](https://github.com/unishare-oss/unishare/commit/1c7fc8c65f75675a2fd349194e8cda66d2df0c13))
- **web:** open the mentioned person's profile from a comment mention ([b79886f](https://github.com/unishare-oss/unishare/commit/b79886f5ff720d74eb8cdfa37d1127b71aaa1b6c))
- **web:** share a post with only a link or text ([4207efc](https://github.com/unishare-oss/unishare/commit/4207efce015d43f243a11d68e59e84ea4282104c))
- **web:** show a link preview or text excerpt for posts without files ([81bfdb3](https://github.com/unishare-oss/unishare/commit/81bfdb371e6035f96ec3a7bce380f007c7dc9df2))
- **web:** show site notices at the top of every page ([867478e](https://github.com/unishare-oss/unishare/commit/867478e41d2ec972c27086517cb248b9bb2cb2b6))
- **web:** show the exam countdown in the sidebar and phone top bar ([17f59c2](https://github.com/unishare-oss/unishare/commit/17f59c20cb2319df8d67a3278772ec299c84d15a))
- **web:** tell students when the AI is busy or switched off ([478e06d](https://github.com/unishare-oss/unishare/commit/478e06d706367192f3b6f97e229f2581b422a0f8))

# [0.39.0](https://github.com/unishare-oss/unishare/compare/v0.38.0...v0.39.0) (2026-11-28)

### Bug Fixes

- **api:** remind exams created inside the 14-day window ([708e682](https://github.com/unishare-oss/unishare/commit/708e682d534505b37040b3be62df8ad253bc500d))
- **api:** show exam reminder dates in Bangkok time ([74b2d4d](https://github.com/unishare-oss/unishare/commit/74b2d4de7e7241896544ecd5dfea3ddcf8189cb5))
- convert Thai Buddhist-era exam dates and show 4xx import messages ([37eb60c](https://github.com/unishare-oss/unishare/commit/37eb60c37bc800d1df2fd1766e0f5bdbd6e3cf3b))

### Features

- **api:** parse an exam timetable file and publish its exams in bulk ([44105b0](https://github.com/unishare-oss/unishare/commit/44105b0cc7162917a9248153b7902820fa32b03c))
- **api:** rebuild merged date rows in PDF exam timetables ([532b07f](https://github.com/unishare-oss/unishare/commit/532b07f82e380f1e9f9b637783bb8f8b1f4f8a0a))
- explain hard timetable files and flag rows the AI couldn't read ([e136753](https://github.com/unishare-oss/unishare/commit/e136753232a04517279f4bb3b0bc4a360129e298))
- fix exam timetable rows that didn't match a course ([7cb66af](https://github.com/unishare-oss/unishare/commit/7cb66afd9749b27054abbfc1df589c22975592e7))
- let admins choose a university before importing a timetable ([b0887d5](https://github.com/unishare-oss/unishare/commit/b0887d5f1c9063f2d0799701019ed14a1532d277))
- skip duplicate exams and warn about moved ones on import ([5880fa6](https://github.com/unishare-oss/unishare/commit/5880fa69f9829d647ea4cc7361f5d2d684ca7c3c))
- **web:** import an exam timetable from the calendar ([6d6fe96](https://github.com/unishare-oss/unishare/commit/6d6fe96c4155b38c46ef776d390e065f0351f1cc))

# [0.38.0](https://github.com/unishare-oss/unishare/compare/v0.37.0...v0.38.0) (2026-11-28)

### Bug Fixes

- **api:** answer 503 when the AI provider refuses on a spending limit or a paused key ([bd89d17](https://github.com/unishare-oss/unishare/commit/bd89d17cea2bd53355317e939bf7c018a72bc6c2))
- **api:** leave Gemini room to think within its output cap, and log replies that hit it ([bd6de3c](https://github.com/unishare-oss/unishare/commit/bd6de3c51dba85a9ba7ab5e2a73be548922635ae))
- **api:** save suggested questions only while the post still has the summary they came from ([5708c5b](https://github.com/unishare-oss/unishare/commit/5708c5b1c9d7e3aa3b43e0071f1ab15e0e998366))
- **api:** write the SQL for the suggested questions migration ([17de7b9](https://github.com/unishare-oss/unishare/commit/17de7b9b0c1b2dcdb297deffc375b8e9c150ef7a))
- serialize course saves and refresh exams after saving ([a659c35](https://github.com/unishare-oss/unishare/commit/a659c35052e31630da4546f42066170d4da9622b))
- **web:** keep the AI chat draft when the panel is closed and reopened ([b828f5d](https://github.com/unishare-oss/unishare/commit/b828f5da6a38871bab68d195593a1bac53dbbf75))
- **web:** leave code untouched when converting math, and keep MathML for screen readers ([07f18cb](https://github.com/unishare-oss/unishare/commit/07f18cb1cc5e6524817136ecb05313d6f62f0675))
- **web:** make received chat bubbles visible in light mode ([168100f](https://github.com/unishare-oss/unishare/commit/168100ff3e4a96b2a8153ae45045d2566cbcc550))
- **web:** open the post from anywhere on its feed card ([60f6fed](https://github.com/unishare-oss/unishare/commit/60f6fed0ac1fcfc4b67e5fe66d6f3add6e08dbc9))
- **web:** remove the generate summary button from posts ([4604d31](https://github.com/unishare-oss/unishare/commit/4604d31ee03760ba14de5a573b2d33088371fefe))
- **web:** show white text in sent chat bubbles ([332ced6](https://github.com/unishare-oss/unishare/commit/332ced6bc44f889a9b75286673f3594091be8c2f))
- **web:** tidy profile spacing, user page post list and toast position ([8d9d76d](https://github.com/unishare-oss/unishare/commit/8d9d76dd39d233a5eab9a5c7fa91f7fd22eb23ba))
- **web:** tighten comment spacing, pad the saved list, tidy notifications ([3a4c459](https://github.com/unishare-oss/unishare/commit/3a4c459e95a29a0f7d52ec6f63504a9e4f27ff66))
- **web:** update the key check when the private key changes ([#250](https://github.com/unishare-oss/unishare/issues/250)) ([ac9f387](https://github.com/unishare-oss/unishare/commit/ac9f38705e9bbe763333e5c92a324d71f8f31903))

### Features

- **api:** add the yearly my courses list for students ([b49ce22](https://github.com/unishare-oss/unishare/commit/b49ce22f9e68f24c0b060cdc3cd6999f28469ba5))
- **api:** build A2UI practice quiz surfaces ([a0e2283](https://github.com/unishare-oss/unishare/commit/a0e2283f75bf875ba8aa20e64943aed89385af2b))
- **api:** filter exams to the student's courses ([3cbb867](https://github.com/unishare-oss/unishare/commit/3cbb86794446f9f685826b87e8a446c0eb202d28))
- **api:** generate practice quiz surfaces for a post ([ab3ea81](https://github.com/unishare-oss/unishare/commit/ab3ea81055837204ab5d3231e7e479353fe1a14e))
- **api:** keep existing post summaries instead of regenerating them ([d59e043](https://github.com/unishare-oss/unishare/commit/d59e0434df8bb60951e1886e6d1b8961c0972dd9))
- **api:** match course suggestions with existing post embeddings ([44b6431](https://github.com/unishare-oss/unishare/commit/44b64317679f5f2714c3d10ded4ee85f3a9cd66f))
- **api:** name the correct option in practice quiz answers ([f017242](https://github.com/unishare-oss/unishare/commit/f017242b1fa81d51631f38034e8d385a2825b150))
- **api:** remind only students taking the exam's course ([5a93314](https://github.com/unishare-oss/unishare/commit/5a93314924c2ecbf34d7c2e3a0352fa4b4f4abad))
- **api:** require a client-written summary when MCP posts include files ([e3098f7](https://github.com/unishare-oss/unishare/commit/e3098f7f7ba5a63c5928c80a62c08f10a66e5332))
- **api:** save a student's courses for the academic year ([93a58ce](https://github.com/unishare-oss/unishare/commit/93a58ce9d8e3e3325d1e4884a84e5ca25bdbee9a))
- **api:** send Gemini requests through an optional base URL and cap their output ([c0aff47](https://github.com/unishare-oss/unishare/commit/c0aff47a68e85436ad5f61f7f2b5457063869415))
- **api:** serve cached suggested questions for a post ([6fb27df](https://github.com/unishare-oss/unishare/commit/6fb27dfd1031e4297f1ef34a1f427896bd63f6ab))
- **api:** serve stored suggested questions instead of caching them in memory ([af08df8](https://github.com/unishare-oss/unishare/commit/af08df8f7b2ddc7da3d5e7e2395b05487fd9d67a))
- **api:** stream Gemini replies ([e991fb4](https://github.com/unishare-oss/unishare/commit/e991fb4c9cf218dfe9ae3dae12610ae391813299))
- **api:** suggest courses from uploaded files ([da18c2a](https://github.com/unishare-oss/unishare/commit/da18c2a70a506a2302b9f2ed6163628b9d326cba))
- **api:** track pending uploads before a post is shared ([d546ba3](https://github.com/unishare-oss/unishare/commit/d546ba311881264442b469161aba0f980b16ef75))
- **api:** write suggested chat questions from a post summary ([bfa20db](https://github.com/unishare-oss/unishare/commit/bfa20dbc3513be1b76134630cca5f0d2c759feb0))
- **api:** write suggested questions when a post is summarised ([f396b32](https://github.com/unishare-oss/unishare/commit/f396b32de6881719432b3ba7507cc1c97a06369c))
- content-based suggestions, richer AI replies and shared AI components ([#252](https://github.com/unishare-oss/unishare/issues/252)) ([b0d0570](https://github.com/unishare-oss/unishare/commit/b0d05707017e8ae007d0db13ff17120c72b74a10))
- **web:** add a copy button to finished AI replies ([9d4107c](https://github.com/unishare-oss/unishare/commit/9d4107ccce4b00448f941e7311baa686a6baf969))
- **web:** add a public /support page ([9bf44d8](https://github.com/unishare-oss/unishare/commit/9bf44d80840810b9f36bf1ca7e0e46e9fd0904f6))
- **web:** add Noto, the animated note mascot ([e2f77e7](https://github.com/unishare-oss/unishare/commit/e2f77e732a39ca70c7f4d8e7419e990fa515a69d))
- **web:** add regenerate to the post AI chat hook ([dee3d10](https://github.com/unishare-oss/unishare/commit/dee3d10c6d6facbd3ad912da9b7cfa866f1f3e4f))
- **web:** add shared AI message, suggested prompts and composer components ([433ba95](https://github.com/unishare-oss/unishare/commit/433ba952a79f40190d8bcd088f2c255df2d84270))
- **web:** apply design system tokens and self-hosted fonts ([f3def0c](https://github.com/unishare-oss/unishare/commit/f3def0c351d3ad19f4b9be8ab8631d825c91870a))
- **web:** ask students to check their courses once a year ([dfa81fb](https://github.com/unishare-oss/unishare/commit/dfa81fb692bbbc3e198800665afd09ee19159ac2))
- **web:** build the course page ([3560ce8](https://github.com/unishare-oss/unishare/commit/3560ce8e07272588dd7c205041b87dfd3f1ca5c5))
- **web:** build the new app shell ([a907163](https://github.com/unishare-oss/unishare/commit/a907163fb6688d8110ef0e05151faa70dc61fb17))
- **web:** build Today ([57726b6](https://github.com/unishare-oss/unishare/commit/57726b630efb6f461244fd86526f77aff24010e1))
- **web:** change my courses from the my courses card ([ac128ef](https://github.com/unishare-oss/unishare/commit/ac128ef5ac31e68934e0629b4e558ddaa9bbc471))
- **web:** colour code blocks in AI replies ([e7987c1](https://github.com/unishare-oss/unishare/commit/e7987c17fec906b4456c006622589cf0defebdbc))
- **web:** make the note page calm ([519bab2](https://github.com/unishare-oss/unishare/commit/519bab2a3aa83899a0d8518be4c1765a3be26732))
- **web:** mark practice quiz answers from an A2UI surface ([e64d478](https://github.com/unishare-oss/unishare/commit/e64d478b591db13fa7860d7f7e41afdfae6380de))
- **web:** offer a practice quiz in the post AI chat ([2321255](https://github.com/unishare-oss/unishare/commit/2321255dcb11736728fe8de44b4357af0ccd6cfb))
- **web:** pass A2UI actions to the app and show surface text as plain text ([05d87a5](https://github.com/unishare-oss/unishare/commit/05d87a5c3f119711d086bf2548a4e67e9c82b691))
- **web:** render A2UI surfaces from agent messages ([348ed68](https://github.com/unishare-oss/unishare/commit/348ed68a960c0767d1e2713dff35afdcda820405))
- **web:** render tables and math in AI replies ([78f958f](https://github.com/unishare-oss/unishare/commit/78f958fd3aacb62bf33a68fbe14807585da9de48))
- **web:** restructure the landing footer and add Support and Status links ([200abf3](https://github.com/unishare-oss/unishare/commit/200abf359773925e4823111c50dc52ae8327093b))
- **web:** restyle buttons, tabs, toasts and dropdowns to the demo ([58c1b47](https://github.com/unishare-oss/unishare/commit/58c1b4757da2197595c92bfd45eedc47dd8d2bc1))
- **web:** reveal streaming AI replies smoothly instead of a chunk at a time ([074832f](https://github.com/unishare-oss/unishare/commit/074832f1fc6f778e79edc9d9aa65948cdc725302))
- **web:** share a note in one step ([544aefc](https://github.com/unishare-oss/unishare/commit/544aefc7f5697cc77711d3fbb537409a47867d3d))
- **web:** show a typing caret and a retry button on AI replies ([24cdf0d](https://github.com/unishare-oss/unishare/commit/24cdf0d025b5eee7ed65b0cc8f32f404596c1c18))
- **web:** show bouncing dots and a still-thinking label while the AI works ([49c8d4f](https://github.com/unishare-oss/unishare/commit/49c8d4faf1f40e995e4be664fedca4685c0a27f2))
- **web:** show course suggestions in the share form ([ea35530](https://github.com/unishare-oss/unishare/commit/ea35530b0cbdd55ab8390944d31068695f82bfb8))
- **web:** show my exams on Today and in the calendar ([75851cc](https://github.com/unishare-oss/unishare/commit/75851ccdac9fdd9f8081f3e4a1789fafbc806a8d))
- **web:** show this year's courses in the my courses card ([1dfc95d](https://github.com/unishare-oss/unishare/commit/1dfc95dc0470eae8520cbced22fd2b7a03e75ae3))
- **web:** style A2UI surfaces with the app's design tokens ([8fabb33](https://github.com/unishare-oss/unishare/commit/8fabb33c7cfb3072423a128b1fd28cf006571b93))
- **web:** suggest chat questions written from the post ([270bc19](https://github.com/unishare-oss/unishare/commit/270bc19f55e8e99ef01dcdddc46bbdae2c9d6a5d))
- **web:** suggest opening questions in the post AI chat ([415527c](https://github.com/unishare-oss/unishare/commit/415527cc10e3886fb6d5d0407ba3e028bd1bbe5b))
- **web:** use the display font for the support, privacy and terms headings ([474c747](https://github.com/unishare-oss/unishare/commit/474c7474942d47467d049704a3e265d3118511d8))

# [0.37.0](https://github.com/unishare-oss/unishare/compare/v0.36.0...v0.37.0) (2026-11-14)

### Features

- **api:** emit structured JSON logs in production ([9ce61fc](https://github.com/unishare-oss/unishare/commit/9ce61fc98f185a99b1f76f4f454c222e80e5934c))
- **api:** expose trace id to clients and log user id ([9f851df](https://github.com/unishare-oss/unishare/commit/9f851df8b33eabeb4b78e533a62cb649fac43062))
- **api:** use log level names Loki can detect ([3825394](https://github.com/unishare-oss/unishare/commit/3825394baef6662cec7406db09027d9d2cf88540))
- **web:** show a copyable Error ID on server errors ([5cb0137](https://github.com/unishare-oss/unishare/commit/5cb013790910092e686849de577039acc8dd282d))

# [0.36.0](https://github.com/unishare-oss/unishare/compare/v0.35.4...v0.36.0) (2026-11-09)

### Bug Fixes

- address review comments on university faculties ([0d92980](https://github.com/unishare-oss/unishare/commit/0d92980c9144165568ad26e14874b2f5fbb817d5))
- address review findings on university faculties ([#203](https://github.com/unishare-oss/unishare/issues/203)) ([d7cf051](https://github.com/unishare-oss/unishare/commit/d7cf05121c6e0fab4e07c224d85c363fa020eb98))
- **api:** scope feedback and post creation, apply review fixes ([d4a4b5d](https://github.com/unishare-oss/unishare/commit/d4a4b5df1ddfc3f7bb38cca977ec0e09adf230c4))
- **auth:** clear the university when uniauth lists no memberships ([48ddab7](https://github.com/unishare-oss/unishare/commit/48ddab7b338252c793e31fe191b97bc846930890))
- **auth:** refuse client-posted ID tokens on sign-in and link ([e98593e](https://github.com/unishare-oss/unishare/commit/e98593e9345aaba29c3f6376615ea26ab0b9ebc7))
- **boards:** load existing board images once Excalidraw is ready ([#219](https://github.com/unishare-oss/unishare/issues/219)) ([60de086](https://github.com/unishare-oss/unishare/commit/60de08674ad71aed4ce2020116676e5eee6b2b7b))
- close link previews to guests and harden guest sign-in ([8e5f206](https://github.com/unishare-oss/unishare/commit/8e5f20683c3e57e9c9c4fbbb26b60c5c70579c64))
- **deps:** patch dependency security vulnerabilities ([8550f94](https://github.com/unishare-oss/unishare/commit/8550f944660191362397455612b3c42a3480c6e1))
- **web:** address code review on US-21 ([dc70502](https://github.com/unishare-oss/unishare/commit/dc705027c49934012d58c415bf9839a8135ed6f6))
- **web:** change the profile picture on unicorp ([6cc3ec0](https://github.com/unishare-oss/unishare/commit/6cc3ec056ef73e69f8306856f0db4f9de2bc4b74))
- **web:** handle sign-in errors and parse return paths ([6d52206](https://github.com/unishare-oss/unishare/commit/6d522064e52618a137219321dff8cde336d00135))
- **web:** let /auth/return finish for signed-in users; picker button on departments ([f261866](https://github.com/unishare-oss/unishare/commit/f26186639ab36bc49d6cc6573a2e3c1c612bf6bb))
- **web:** refuse return paths that normalize to // ([22988d3](https://github.com/unishare-oss/unishare/commit/22988d32d61a57e735e33e6d366dd5dabf787654))

### Features

- **api:** departments belong to a faculty of a university ([5496df5](https://github.com/unishare-oss/unishare/commit/5496df598820eca6de8d463848236f1daf2f8e49))
- **api:** keep AI chat and MCP inside the university ([#213](https://github.com/unishare-oss/unishare/issues/213)) ([ee91992](https://github.com/unishare-oss/unishare/commit/ee91992e7cbe1b0c001224bcec0503f999f81832))
- **api:** limit moderators to their own university ([30e2ced](https://github.com/unishare-oss/unishare/commit/30e2cedf9429970a6de46b5351448b8d44b84d34))
- **api:** scope course content to the university ([#212](https://github.com/unishare-oss/unishare/issues/212)) ([83fbfe5](https://github.com/unishare-oss/unishare/commit/83fbfe51946543475507155c7c0ecc75a4b7b1f8))
- **api:** show posts only inside their university ([#211](https://github.com/unishare-oss/unishare/issues/211)) ([390c630](https://github.com/unishare-oss/unishare/commit/390c6309da7eae78b6dd6cf78039400db2cb99ad))
- **auth:** link universities by UniAuth slug (US-12) ([610d540](https://github.com/unishare-oss/unishare/commit/610d54052ab59e1e1d6c2668c9e10c4277fd2475))
- **auth:** take the university only from uniauth ([#210](https://github.com/unishare-oss/unishare/issues/210)) ([4308724](https://github.com/unishare-oss/unishare/commit/43087249f0cbd2d2d5a2edc2e84be15c2cd6a013))
- let guests browse one university read-only ([#214](https://github.com/unishare-oss/unishare/issues/214)) ([108a3ba](https://github.com/unishare-oss/unishare/commit/108a3ba41564b185da2849cf1ca1e07361e9c87b))
- **seed:** add Mae Fah Luang University schools, majors and courses ([4fd5ab8](https://github.com/unishare-oss/unishare/commit/4fd5ab87f200c79d9be8d38a2ce89dd4f1f57406))
- **web:** show only your university's majors, grouped by faculty ([6893277](https://github.com/unishare-oss/unishare/commit/6893277f48e841e99c3a969f6ca25090899f16cc))
- **web:** show where to pick a university and refresh on return (US-21) ([54215b6](https://github.com/unishare-oss/unishare/commit/54215b6702b19437cd48403a5b239174b9654587))

## [0.35.4](https://github.com/unishare-oss/unishare/compare/v0.35.3...v0.35.4) (2026-11-01)

### Bug Fixes

- **web:** change the profile picture on unicorp ([d21f67e](https://github.com/unishare-oss/unishare/commit/d21f67ec51fdb6c22d9c45efd571465cec83932c))

## [0.35.3](https://github.com/unishare-oss/unishare/compare/v0.35.2...v0.35.3) (2026-10-27)

### Bug Fixes

- **deps:** patch dependency security vulnerabilities ([44f20cd](https://github.com/unishare-oss/unishare/commit/44f20cd488f0d0526a0b258e206d2972ddee020b))

## [0.35.2](https://github.com/unishare-oss/unishare/compare/v0.35.1...v0.35.2) (2026-10-27)

### Bug Fixes

- **notifications:** key comment notifications by COMMENT_ADDED ([cd7d223](https://github.com/unishare-oss/unishare/commit/cd7d223278f17169ec529181e02e9939cdbd7b3a)), closes [#195](https://github.com/unishare-oss/unishare/issues/195)

## [0.35.1](https://github.com/unishare-oss/unishare/compare/v0.35.0...v0.35.1) (2026-10-26)

### Bug Fixes

- **boards:** keep sessions open on invalid live updates ([77f561b](https://github.com/unishare-oss/unishare/commit/77f561b5dbdc785efa3d633178002bd02951a785))
- **boards:** recover owner encryption keys when reopening boards ([10f87ba](https://github.com/unishare-oss/unishare/commit/10f87ba60b79e81ca8087ee293f5970129af36ca))
- **boards:** verify content before saving recovery keys ([9dd16df](https://github.com/unishare-oss/unishare/commit/9dd16df0877d3ed1fac9c161303f85acbdd1d312))
- **boards:** wait for initial snapshot before trusting live keys ([589e370](https://github.com/unishare-oss/unishare/commit/589e370d0c4e1c21cb5c581a0435fcfe0c7ad600))

# [0.35.0](https://github.com/unishare-oss/unishare/compare/v0.34.0...v0.35.0) (2026-10-24)

### Bug Fixes

- **comments:** log failed mention and comment notifications instead of crashing ([07664a2](https://github.com/unishare-oss/unishare/commit/07664a26528485a77a6ec894e22b391b5cce803b))
- **comments:** skip mention lookups when signed out and test mention DTO limits ([49e2003](https://github.com/unishare-oss/unishare/commit/49e2003fbaacfd1603d9f5a06a037ec61db14016))

### Features

- **comments:** change mentions when editing a comment ([3a2efba](https://github.com/unishare-oss/unishare/commit/3a2efba16f2a241b7966d6eeb54c500015ba011c))
- **comments:** mention followed or following users in comments ([1389f8b](https://github.com/unishare-oss/unishare/commit/1389f8b9428903a195c5cb27674b64e891061b7c))
- **notifications:** notify people mentioned in a new comment ([9a7f8a4](https://github.com/unishare-oss/unishare/commit/9a7f8a401ee2bbdb4cebc08d3c47c61cb37c1aad))
- **web:** mention people in comments and highlight mentions ([315ad4d](https://github.com/unishare-oss/unishare/commit/315ad4d2a6659dc6f72ce934ed915d27c6f72bd1))
- **web:** mention people when editing a comment ([2d998de](https://github.com/unishare-oss/unishare/commit/2d998defcbcd725567962002e6425b0523aae140))
- **web:** open a mentioned comment from its notification ([3a019b3](https://github.com/unishare-oss/unishare/commit/3a019b3be5e15c5dff1625bfc8e5fe7d68383b31))

# [0.34.0](https://github.com/unishare-oss/unishare/compare/v0.33.0...v0.34.0) (2026-10-21)

### Features

- **api:** verify and enforce shared Unicorp acceptance ([267b714](https://github.com/unishare-oss/unishare/commit/267b714c8589695ddea4afc475fab5c10399ec40))
- **web:** reuse central acceptance during Unishare sign-in ([c677d23](https://github.com/unishare-oss/unishare/commit/c677d23422b946987f4f23af1ae7270a4126e51a))

# [0.33.0](https://github.com/unishare-oss/unishare/compare/v0.32.0...v0.33.0) (2026-10-19)

### Bug Fixes

- **uniauth:** lock-safe identity events, memberships from the directory, manual unique index ([e7ffa10](https://github.com/unishare-oss/unishare/commit/e7ffa10cad064f50af7d94cbf49e13b8cccaa8e6))

### Features

- **api:** add the uniauth mapping report and the migration runbook ([d3a7265](https://github.com/unishare-oss/unishare/commit/d3a726598c445d8fe062ade756cd6235ea7b0427))
- **api:** apply uniauth v1 identity events and reconcile from the change feed ([1a44d52](https://github.com/unishare-oss/unishare/commit/1a44d52466201769ae8b2de4cf6416dacd31c510))

# [0.32.0](https://github.com/unishare-oss/unishare/compare/v0.31.2...v0.32.0) (2026-10-18)

### Bug Fixes

- **build:** bundle fonts without Google CSS fetches ([1f7aae2](https://github.com/unishare-oss/unishare/commit/1f7aae268bec16c7ea3a7e9b1444828b59026eb4))
- **build:** use webpack for production font compilation ([e1728e9](https://github.com/unishare-oss/unishare/commit/e1728e9a40204e761b0d2d73a5e583e839511bd2))
- **ci:** isolate feature builds from deployment write-back ([1ed4d9d](https://github.com/unishare-oss/unishare/commit/1ed4d9d1a302483ed00e875cb30fe6a3876ef863))
- **deploy:** build web proxies with internal API addresses ([8d0e521](https://github.com/unishare-oss/unishare/commit/8d0e52181d4e009278be96b5a072a24b154cf2a1))
- **web:** migrate development domain to psstee.me ([9765f24](https://github.com/unishare-oss/unishare/commit/9765f2426fd23cb1bde49c7e95909cc2f5f8500f))
- **web:** point Tailwind font tokens at bundled next/font variables ([0e5cda5](https://github.com/unishare-oss/unishare/commit/0e5cda59b14c467c13979221691c0d3bc7d01807))
- **web:** remove retired analytics dependency ([60e57e8](https://github.com/unishare-oss/unishare/commit/60e57e8467be53a792af70f68c06d194074010f1))

### Features

- **api:** add request tracing and correct HTTP metrics ([c14dca7](https://github.com/unishare-oss/unishare/commit/c14dca743f56fefe55468e6c2b707833b19b7e17))
- **posts:** track and show when a post was last edited ([4f81370](https://github.com/unishare-oss/unishare/commit/4f81370dae684d5c7955d7a1738d2318b723a1df))

## [0.31.2](https://github.com/unishare-oss/unishare/compare/v0.31.1...v0.31.2) (2026-10-12)

### Bug Fixes

- **build:** bundle fonts without Google CSS fetches ([58c820f](https://github.com/unishare-oss/unishare/commit/58c820fb3d582c173449fa7a7a00e1927e47a2e9))
- **build:** use webpack for production font compilation ([ac6fc59](https://github.com/unishare-oss/unishare/commit/ac6fc59a8564bd16edb09293a9a78ea2c42ed5c7))
- **deploy:** build web proxies with internal API addresses ([f6f405d](https://github.com/unishare-oss/unishare/commit/f6f405dfac39946e3a13eafbfadca7b845d85e66))
- **web:** migrate public domain to psstee.me ([6edb53f](https://github.com/unishare-oss/unishare/commit/6edb53f0aef7c037d294c09205506685556d8fe8))
- **web:** remove retired analytics dependency ([f8d59b7](https://github.com/unishare-oss/unishare/commit/f8d59b707318042583247ad3bef96d0500491bf3))

## [0.31.1](https://github.com/unishare-oss/unishare/compare/v0.31.0...v0.31.1) (2026-10-09)

### Bug Fixes

- **web:** sort post attachments naturally by name ([adb5992](https://github.com/unishare-oss/unishare/commit/adb5992e91044a7151ed53eb487d58d568e4a278))

# [0.31.0](https://github.com/unishare-oss/unishare/compare/v0.30.0...v0.31.0) (2026-10-04)

### Bug Fixes

- **collab:** accept UniShare session cookies after UniAuth sign-in ([15d8e0d](https://github.com/unishare-oss/unishare/commit/15d8e0dad184d0af15e4dc977ff57171cca441d3))

### Features

- integrate shared themes with account sync and cookie rendering ([fdd4c79](https://github.com/unishare-oss/unishare/commit/fdd4c79fb8f4c19654a735b42d3b68fd1b999046))

# [0.30.0](https://github.com/unishare-oss/unishare/compare/v0.29.0...v0.30.0) (2026-09-29)

### Features

- add admin audit log ([c8d3090](https://github.com/unishare-oss/unishare/commit/c8d3090432944be0475e6edd2ca89f83fcd6338c))

# [0.29.0](https://github.com/unishare-oss/unishare/compare/v0.28.0...v0.29.0) (2026-09-29)

### Bug Fixes

- **ai-summary:** group syllabus modules by exam boundaries, drop admin rows ([2e32426](https://github.com/unishare-oss/unishare/commit/2e324263b917e2d534ec9f83f7549c4965f9d963))
- **ai-summary:** retry quiz generation on malformed JSON output ([68ad5c4](https://github.com/unishare-oss/unishare/commit/68ad5c494e30961b166bbab27b5eeb4ec24010e5))
- **api:** add missing migration for exam calendar and course outline schema ([e7b9647](https://github.com/unishare-oss/unishare/commit/e7b9647efc3c76113b0687bdc3dc8d0aafef5e96))
- **api:** align MCP resource URL and request origin with frontend ([9f4e9cc](https://github.com/unishare-oss/unishare/commit/9f4e9ccd160f9b5fc2e3e1d7cbf9f6256d122a09))
- **api:** apply the concise verbosity default to direct API callers ([ea2aacb](https://github.com/unishare-oss/unishare/commit/ea2aacbe0d99a6a2671fb7cc5b406ac06b0465a9))
- **api:** back off long enough for the provider's token window to refill ([9ac8647](https://github.com/unishare-oss/unishare/commit/9ac8647556bc95d3ea6b51700529d1b8aa65bf5e))
- **api:** block the generator's task status route from the editor frame ([1d47595](https://github.com/unishare-oss/unishare/commit/1d475959eb6ddfd5d0aeda7fa13821cb9878201f))
- **api:** clear a rejected generator session instead of replaying it ([361649c](https://github.com/unishare-oss/unishare/commit/361649c2e8afdd0329cc1c03fe544213714c5959))
- **api:** clear the avatar when it's removed in uniauth ([283f17a](https://github.com/unishare-oss/unishare/commit/283f17ae2b1b19501829a6386e70b4cad62cf996))
- **api:** delete a failed job's uploads instead of orphaning them ([40e7692](https://github.com/unishare-oss/unishare/commit/40e76928399b1ed65dd7e56d1105f496ed1545c0))
- **api:** expose MCP board drawing tool ([76a95c4](https://github.com/unishare-oss/unishare/commit/76a95c48ae42c2e5745703b790a63b5eb76ff946))
- **api:** expose MCP board drawing tool ([ed772a8](https://github.com/unishare-oss/unishare/commit/ed772a83ebd9cb91b20fa83ad40c90b58ed69ca6))
- **api:** fail closed when the editor's forwarded uri is missing ([a808e3d](https://github.com/unishare-oss/unishare/commit/a808e3d4d4df9b5b67404608a086ba56939b5855))
- **api:** gate the editor with a method-aware allow-list ([bfeb9eb](https://github.com/unishare-oss/unishare/commit/bfeb9ebda182053ff251e40724764ffd3a396001))
- **api:** humanise provider errors, drop deck concurrency to 1 ([3e7b891](https://github.com/unishare-oss/unishare/commit/3e7b89139f3b684d437cd3cbca054608e607c430))
- **api:** key shared deck availability on the artifact, not the status ([c9a51b1](https://github.com/unishare-oss/unishare/commit/c9a51b13e463a921c992e931d20493957dc661aa))
- **api:** retry deck generation, auto-queue over quota, exempt failures ([18aee2e](https://github.com/unishare-oss/unishare/commit/18aee2e100c009e3c20bf616d3d07294c97bd8cf))
- **api:** serve deck downloads with a real filename ([6388b29](https://github.com/unishare-oss/unishare/commit/6388b298e0f5c9587d3f93bb62591cd5a64aefce))
- **api:** signing out one device ends only that device's sessions ([8f334a2](https://github.com/unishare-oss/unishare/commit/8f334a2ac02210581dfdd0f4365beafe583932b6))
- **api:** unwrap the paginated template list so decks are not pinned to general ([d7ba04c](https://github.com/unishare-oss/unishare/commit/d7ba04c10cfa15b9df19d2dc58e0a37c1a1f5b9a))
- **api:** update default groq model, llama-3.3-70b-versatile was removed ([ac87a6b](https://github.com/unishare-oss/unishare/commit/ac87a6bbe68f3038dbaf1cb6d475bd5b252c918f))
- **ci:** correct docker.yml change detection base and guard release.yml branch ([f8685f4](https://github.com/unishare-oss/unishare/commit/f8685f4cde07a462fafbf6afb4a76f01a6c5ad93))
- default decks to concise to cut generator retry tokens ([35f7b4f](https://github.com/unishare-oss/unishare/commit/35f7b4f0e0b2ebeda16cb69018ca00b2e3ea8e9f))
- lower max slides to 10 to fit the provider rate limit ([51a948c](https://github.com/unishare-oss/unishare/commit/51a948c09e4cb8a591924f7f38dba95d69970365))
- **mcp:** address Copilot review findings on PR [#139](https://github.com/unishare-oss/unishare/issues/139) ([9011ead](https://github.com/unishare-oss/unishare/commit/9011ead015f8b1ccd7d6e9a103b1e8d0e69edf02))
- **mcp:** correct courses:read scope and unify FRONTEND_URL fallbacks ([f956f6a](https://github.com/unishare-oss/unishare/commit/f956f6a6dd3cded1138b1b412b51ffb484d00215))
- **mcp:** create MCP boards unencrypted, since no browser key ever exists for them ([fbb2997](https://github.com/unishare-oss/unishare/commit/fbb2997bd59335276f56aac75607785c1d3448f9))
- **mcp:** gate mcp inspector cors origin and improve draw_board errors ([0d20462](https://github.com/unishare-oss/unishare/commit/0d20462abc2e12343dd57abe8315fd6f3a43db02))
- **mcp:** generate styled board elements ([ef1cc3f](https://github.com/unishare-oss/unishare/commit/ef1cc3fc60f5ac0c7df4a24d522e3afaea02b303))
- **mcp:** generate styled board elements ([f4b875d](https://github.com/unishare-oss/unishare/commit/f4b875dd21580a97383416ad826c16b1402a821a))
- use never[] params for scope metadata helpers to satisfy strictFunctionTypes ([379a988](https://github.com/unishare-oss/unishare/commit/379a988453a9831e1959a7a6995f8e8ff54fdffc))
- **web:** address navbar review feedback ([36ea583](https://github.com/unishare-oss/unishare/commit/36ea58311ff29d5f8ae5b561491384e3c3870146))
- **web:** address navbar review feedback ([3f2c961](https://github.com/unishare-oss/unishare/commit/3f2c9613fa4f5dd1b351a1a2790ecfd3bae7edd7))
- **web:** allow editor downloads, clarify the save action ([e5ccd55](https://github.com/unishare-oss/unishare/commit/e5ccd550671e0061b9aaea4536fdf84fbf320dcf))
- **web:** calendar today-selected corners and dropdown chevron overflow ([f23a736](https://github.com/unishare-oss/unishare/commit/f23a73673f7fc9002d65bcabcdf528115e03a48f))
- **web:** decide the silent check on mount instead of setting state in an effect ([05d55d1](https://github.com/unishare-oss/unishare/commit/05d55d1ff29f4fd742d13668c722c70f5920241a))
- **web:** don't let a background outline refetch clobber an unsaved AI-extraction preview ([ddc7084](https://github.com/unishare-oss/unishare/commit/ddc70847a32658fbf1e546f4e308be48a8c97bf6))
- **web:** drop the null denominator on the decks library header ([1ff0e02](https://github.com/unishare-oss/unishare/commit/1ff0e02a26f79e590d0753044ad86fb2c4fde237))
- **web:** expire the old cookie on the public host's parent domain ([9d63e84](https://github.com/unishare-oss/unishare/commit/9d63e844c46ab8f48549f2da877a00ef1ba1b147))
- **web:** expire the old cookie on the public host's parent domain ([da4c81a](https://github.com/unishare-oss/unishare/commit/da4c81a2b97655f0ccd893b0a83c48d6aefa4fd3))
- **web:** expire the old domain-wide cookie through the cookies API ([328ea3d](https://github.com/unishare-oss/unishare/commit/328ea3d694044665e6a593fc9e65cf2a696982e4))
- **web:** expire the old domain-wide cookie through the cookies API ([52da86b](https://github.com/unishare-oss/unishare/commit/52da86b19b34e92ae0689231f61a611039a0b12a))
- **web:** fall back to initials for avatars on unlisted image hosts ([db4aeab](https://github.com/unishare-oss/unishare/commit/db4aeab911f4c2b859cab18f2650fed5df0c8148))
- **web:** hide hero overflow elements on mobile ([a59bf15](https://github.com/unishare-oss/unishare/commit/a59bf154d6c4df2bdff6d46b640db1aa3bb511a9))
- **web:** lock uniauth-owned profile fields and render stable account links ([dc5c749](https://github.com/unishare-oss/unishare/commit/dc5c749117019d948a6f460233595381b29d6eec))
- **web:** move proxy to project root and use getSessionCookie for landing redirect ([e529e28](https://github.com/unishare-oss/unishare/commit/e529e28f854b655549d97a0d7a5f0a266b53a2ef))
- **web:** remove inner rounding for board image ([1284a19](https://github.com/unishare-oss/unishare/commit/1284a19178af442d420cde770ffc61f33cc87a43))
- **web:** render avatars uploaded on uniauth ([69ee0f8](https://github.com/unishare-oss/unishare/commit/69ee0f83c5feccbf06865605a617933358748e6f))
- **web:** run the silent uniauth check on protected deep links ([6bde88e](https://github.com/unishare-oss/unishare/commit/6bde88e5e7aa87ff459fe9137850dbbb5744c6b5))
- **web:** show an alert when the template list comes back empty ([231e1a8](https://github.com/unishare-oss/unishare/commit/231e1a8a820b83120b8a88195906984531c8c9cc))
- **web:** show the deck on the shared page, not just a download ([de6ef6e](https://github.com/unishare-oss/unishare/commit/de6ef6ef91947ed0acdbce26d3801120aed70d30))
- **web:** show the sign-in button when the login page's silent check says no ([8d9de93](https://github.com/unishare-oss/unishare/commit/8d9de93a6afe6076aaab31ad3f1a7559f02a7b9a))
- **web:** sign out through uniauth's /logout page, not end-session ([9512d08](https://github.com/unishare-oss/unishare/commit/9512d0804d548e3adfcdba468560037384530c81))
- **web:** truncate long dynamic titles in page header ([4621629](https://github.com/unishare-oss/unishare/commit/46216297b36dccb00d50951c19a482addce9650a))

### Features

- **ai-summary:** add extractCourseOutline for syllabus-to-modules parsing ([1f7f80f](https://github.com/unishare-oss/unishare/commit/1f7f80fd73a5e729167ad277dd9b9bc3d0d09ce6))
- **api:** add a revocable share token to decks ([c30eb83](https://github.com/unishare-oss/unishare/commit/c30eb830b1983e10f92fdc04fe2546f6f7128a46))
- **api:** add declarative @RequireScope decorator and repository layer for MCP tools ([a8f3ff4](https://github.com/unishare-oss/unishare/commit/a8f3ff4ace8d369576bf16819ee2a46df86afdc2))
- **api:** deck editing, generation options, and pdf render ([867bbd9](https://github.com/unishare-oss/unishare/commit/867bbd935f7ace3865b491e26adf7f666316d15a))
- **api:** delete a user's data when their uniauth account is deleted ([8e3c6af](https://github.com/unishare-oss/unishare/commit/8e3c6afa7dc1e4ac5935fe8098c74f5ffec3411a))
- **api:** embed slide editing via brokered editor accounts ([945a212](https://github.com/unishare-oss/unishare/commit/945a212c4f07c84f38581b3629ee9f1c0a6a161c))
- **api:** end unishare sessions on uniauth back-channel logout ([4e490bd](https://github.com/unishare-oss/unishare/commit/4e490bddc38d150c9e77d6797d163327324208e4))
- **api:** exempt administrators from the deck quota and AI edit cap ([5d00450](https://github.com/unishare-oss/unishare/commit/5d00450f0859e7f680d37708659cd7d55f3159a9))
- **api:** expose deck counts and retries as prometheus gauges ([fbf5907](https://github.com/unishare-oss/unishare/commit/fbf5907b66fcbe65787ccb16dc31eda519e1668d))
- **api:** expose the share token on the owner's own deck ([cf043a4](https://github.com/unishare-oss/unishare/commit/cf043a4082b5c624126b0fd2c34053df94cc3eb1))
- **api:** generate slide decks via queued external generator ([88a4f0d](https://github.com/unishare-oss/unishare/commit/88a4f0ddbd5158005514ec960bed835e3ab85977))
- **api:** keep identity fields and passwords on uniauth ([393a244](https://github.com/unishare-oss/unishare/commit/393a2446b7cc09a24d01f953ac45a6a44f3281bf))
- **api:** let students rename a deck ([b8e6cf6](https://github.com/unishare-oss/unishare/commit/b8e6cf649c5a16c8450fc4686647edd10c214810))
- **api:** link universities to uniauth organizations ([9633ee3](https://github.com/unishare-oss/unishare/commit/9633ee31285af443e67b8830be5af769f308ee3d))
- **api:** refresh a user's copy when their uniauth profile changes ([d1e582b](https://github.com/unishare-oss/unishare/commit/d1e582bd0ce374b0aff031868e3ff84378c1b8e9))
- **api:** report deck generation progress from the generator ([4cae39f](https://github.com/unishare-oss/unishare/commit/4cae39f83c8930c254a77145bdba30b746fe7961))
- **api:** resolve MCP token subjects to unishare users ([1c84a5c](https://github.com/unishare-oss/unishare/commit/1c84a5c887bb19745df51721d02200cf218f3383))
- **api:** retry transient AI provider errors with exponential backoff ([8080681](https://github.com/unishare-oss/unishare/commit/8080681859833c4d465c24cc522b2bb7e816b528))
- **api:** serve shared decks and downloads by share token ([f15e95e](https://github.com/unishare-oss/unishare/commit/f15e95e233b9703fce929a6b279df5b6498453f7))
- **api:** sign in through uniauth over OIDC behind AUTH_MODE ([da5ab29](https://github.com/unishare-oss/unishare/commit/da5ab292b02436b883ea2b6e930ce863018f6d62))
- **api:** soft-delete decks with file cleanup ([cbe2e80](https://github.com/unishare-oss/unishare/commit/cbe2e80dcd95ca54a996ee3d0ca8c531c2ab1054))
- **api:** split re-rendering onto its own queue ([8fd987f](https://github.com/unishare-oss/unishare/commit/8fd987f1e43288036417bd67c4f09a839c1290da))
- **api:** verify MCP access tokens issued by uniauth ([00093b8](https://github.com/unishare-oss/unishare/commit/00093b89a5ae40a391ec53668731f40f03cd75b1))
- **auth:** add MCP OAuth support ([95d4702](https://github.com/unishare-oss/unishare/commit/95d470227b976ac79a642b350a040baa9ec99cf2))
- **auth:** add MCP OAuth support ([e7bdbd0](https://github.com/unishare-oss/unishare/commit/e7bdbd01dd8a4d380245971e62cf953dd496c0fb))
- **courses:** add per-module outline CRUD and AI extraction endpoints ([4980d36](https://github.com/unishare-oss/unishare/commit/4980d36b071c8672980d4292dac0fdac2c3721f0))
- **courses:** filter course lists by whether they have a saved outline ([477878a](https://github.com/unishare-oss/unishare/commit/477878a5b0c123f382343323544bf651f0e328ec))
- **db:** add CourseModuleOutline model and Quiz.moduleNumber ([185bd62](https://github.com/unishare-oss/unishare/commit/185bd6242582d1a41959a6c2db20402709ef1a5e))
- **exams:** add admin/mod-managed exam calendar with 14-day reminder notifications ([733750b](https://github.com/unishare-oss/unishare/commit/733750b5bd6eeba2de183e97be30f1f686f1cf28))
- **exams:** use same-day end time instead of a separate end date ([f999206](https://github.com/unishare-oss/unishare/commit/f999206e07504c574dfddc1f60c0f81f0f9fd371))
- **gitignore:** add gemini.md ([822504b](https://github.com/unishare-oss/unishare/commit/822504bfc7b9a10d918341f9438c0b0b5bbab1b9))
- keep the session cookie on the web host only ([749ab4d](https://github.com/unishare-oss/unishare/commit/749ab4d761585f2fadcbf6ef6477f9408dd38f43))
- **mcp:** add board creation tool ([191822b](https://github.com/unishare-oss/unishare/commit/191822bcb429f732c62f226b6371568dcbede2a8))
- **mcp:** add board creation tool ([93d5194](https://github.com/unishare-oss/unishare/commit/93d51947c007795c04324df9e446aef2082caad6))
- **mcp:** add board deletion tool ([4b8ad6a](https://github.com/unishare-oss/unishare/commit/4b8ad6a4eec00f81d36f7db426eb9de4e868ac16))
- **mcp:** add board deletion tool ([5541901](https://github.com/unishare-oss/unishare/commit/55419018a1c73f69b61437c309b51dae170e7480))
- **mcp:** add board drawing tool ([d54ee2d](https://github.com/unishare-oss/unishare/commit/d54ee2d9820dd2292b538f64e27d1116cb513af6))
- **mcp:** add board drawing tool ([b218b93](https://github.com/unishare-oss/unishare/commit/b218b93e305a7f218f2c2d14454e4658024ef291))
- **mcp:** add board listing tool ([225630d](https://github.com/unishare-oss/unishare/commit/225630d2ff0959c44edadc62448248903829aec8))
- **mcp:** add board listing tool ([76d255a](https://github.com/unishare-oss/unishare/commit/76d255a7dfae6698a3ab6c4e55082be7b33d3bc8))
- **mcp:** add get_board tool with occupied bounds and placement anchors ([8e3b9b7](https://github.com/unishare-oss/unishare/commit/8e3b9b75ddb4fdeba86e04f93a855a7ac7205a85))
- **mcp:** harden MCP endpoint and add board/post tools ([#139](https://github.com/unishare-oss/unishare/issues/139)) ([2697dd6](https://github.com/unishare-oss/unishare/commit/2697dd64515b73cba045d8531011d3fc306e5988))
- **mcp:** rate limit the mcp endpoint by authenticated user ([5c711eb](https://github.com/unishare-oss/unishare/commit/5c711eb123d23e29be3e7c04cdb8f462c33e4983))
- **mcp:** support file attachments in create_post and add interactive post guide ([ebf3bcf](https://github.com/unishare-oss/unishare/commit/ebf3bcf7e33c233672f8adb95ec5a651594ac664))
- **mcp:** support presigned uploads for create_post attachments ([c907769](https://github.com/unishare-oss/unishare/commit/c907769c183f0141a18d697b5811ee13fa8a01ac))
- **quizzes:** generate one quiz per outlined module in bulk ([a13801d](https://github.com/unishare-oss/unishare/commit/a13801d4f3248d2aa5a951d070fbf55c70470369))
- raise max slides to 14 now the pause and concise default hold ([07d44b9](https://github.com/unishare-oss/unishare/commit/07d44b9c1f796bd40a5378c15e09ac4dbdfca762))
- **storage:** add course-outline upload purpose and getObjectBuffer ([403ad60](https://github.com/unishare-oss/unishare/commit/403ad60ef4d7094f295fd32dc5c3962fa3fa9884))
- **web:** add a progress bar to the deck waiting state ([a4ad5cf](https://github.com/unishare-oss/unishare/commit/a4ad5cf0085883f8a8714ba03a1aa93a7f5dcc5d))
- **web:** add bulk-by-module tab to the admin quiz generation page ([ce96732](https://github.com/unishare-oss/unishare/commit/ce9673229ac340ae001887b78148f65a429c2c78))
- **web:** add Connect AI MCP guide dialog and proxy rewrites ([d96fb0a](https://github.com/unishare-oss/unishare/commit/d96fb0ab09453183652eb3ccdfd7d1d30da72d95))
- **web:** add deck share links and a public shared deck page ([7e13443](https://github.com/unishare-oss/unishare/commit/7e13443fcb173ae0ad206c512f2dfd45dc2cfdf5))
- **web:** add decks page with queue position and download ([7522579](https://github.com/unishare-oss/unishare/commit/752257974e29ead929c19b1af2d3380c23bd5a43))
- **web:** add decks to navigation ([1c39aab](https://github.com/unishare-oss/unishare/commit/1c39aabc6c0c7264f1c7dad83432cc40042a6db9))
- **web:** add MCP OAuth consent flow ([5e9fc44](https://github.com/unishare-oss/unishare/commit/5e9fc44a573bb21ee370ca12f8547459ca6afdfa))
- **web:** add MCP OAuth consent flow ([6913197](https://github.com/unishare-oss/unishare/commit/69131970c8ce0d748a6359d59b2f901e1d297068))
- **web:** add public landing page with conditional auth redirect ([74d801f](https://github.com/unishare-oss/unishare/commit/74d801ff0658075d6740419956c58ea808c56ab5))
- **web:** allow a title slot in PageHeader ([896a2a2](https://github.com/unishare-oss/unishare/commit/896a2a241f156aed883e42e3823c3b0e2d945247))
- **web:** deck editor with template picker, slide editing, and preview ([ffc3420](https://github.com/unishare-oss/unishare/commit/ffc34200542185fe8b60e18d85aac56bcb94de3d))
- **web:** delete decks from the library and deck page ([e8cdb1d](https://github.com/unishare-oss/unishare/commit/e8cdb1db7de0b571a16f5dd197b01fdd139811d1))
- **web:** drop the denominator when the deck quota is uncapped ([298750f](https://github.com/unishare-oss/unishare/commit/298750f8c8466d5ee1e3e0842b96f07cb97a176a))
- **web:** embed the course outline editor in the course edit modal ([0285fb1](https://github.com/unishare-oss/unishare/commit/0285fb19f151cd110d192698f1fb3a74bae47b79))
- **web:** generated default avatar instead of a grey initials circle ([3559b27](https://github.com/unishare-oss/unishare/commit/3559b27dbe80b50c714b87df50e4876a7bb9784e))
- **web:** move quiz progress panel above the question card ([da330fb](https://github.com/unishare-oss/unishare/commit/da330fb0285a291fab6f2d767a29f2bab9d95610))
- **web:** rebuild decks UI with distinct waiting states ([cbdd144](https://github.com/unishare-oss/unishare/commit/cbdd144a2f2ca0faebabd74e710927513f7e96e5))
- **web:** render exam calendar in the user's chosen feed style ([43f1626](https://github.com/unishare-oss/unishare/commit/43f1626d678d8b79017ea6805475abd868cbc7f8))
- **web:** replace the slide form with the embedded editor ([951dd0b](https://github.com/unishare-oss/unishare/commit/951dd0b4e816a32ff8a0962ac1873556757062e9))
- **web:** self-playing feature tour and hover-to-front hero on the landing page ([ed8fa9d](https://github.com/unishare-oss/unishare/commit/ed8fa9de29f4bc1f0eacb07ff09133c054300bfd))
- **web:** show full course name in exam list, not just its code ([03f362e](https://github.com/unishare-oss/unishare/commit/03f362ec52a51000c73db139ec08be70aa8c70bb))
- **web:** show reported progress while a deck generates ([34aac05](https://github.com/unishare-oss/unishare/commit/34aac05f8e38db78a3adeca808168ebc12474fe3))
- **web:** sign in with uniauth, with a silent check on first visit ([d320db0](https://github.com/unishare-oss/unishare/commit/d320db0cebc5cdf918085e0d41dff724e09b51fd))
- **web:** sign out of uniauth and link account settings to it ([c205685](https://github.com/unishare-oss/unishare/commit/c205685601a0da11be6cb3c0a41beed32f3307d9))
- **web:** surface extra instructions outside the options disclosure ([6f1f94b](https://github.com/unishare-oss/unishare/commit/6f1f94b8c9e3e130d51f31fcf51f20e2ac8c664d))
- **web:** use board screenshot on landing ([9fd0974](https://github.com/unishare-oss/unishare/commit/9fd09746762cae2932b8f53e4cfa42ac3fde8025))

# [0.19.0](https://github.com/unishare-oss/unishare/compare/v0.18.0...v0.19.0) (2026-04-20)

### Bug Fixes

- **api:** add SSRF protection to getLinkPreview ([a140ccb](https://github.com/unishare-oss/unishare/commit/a140ccb577dc768bbc2c24808b07eec05315d7d5))
- **api:** require auth and rate-limit GET /chat/link-preview ([209231b](https://github.com/unishare-oss/unishare/commit/209231bd27710d0ea92e80c071be69ae0133cb2c))
- **chat:** address PR review findings ([0a83c5e](https://github.com/unishare-oss/unishare/commit/0a83c5e4838c448a01449c1943d16e5505be7c57))
- **chat:** fix e2e decryption and first-time key generation ([d978940](https://github.com/unishare-oss/unishare/commit/d978940319ec43fad83ce9392d5ba034dae3e367))
- **chat:** fix useMemo deps and refetch room on upgrade settled ([7eed548](https://github.com/unishare-oss/unishare/commit/7eed548d640901b764d86ee31c39b2e2bf4f422d))
- **chat:** gate encryption on hasRoomKey with user-facing error ([3a764a9](https://github.com/unishare-oss/unishare/commit/3a764a98cedd8ee98cb79ef386c7474c1a8e97ee))
- **chat:** only apply press animation on touch devices ([e918167](https://github.com/unishare-oss/unishare/commit/e918167a1f9147c560669fba38fb58a2f0e01aac))
- **chat:** only mark message as LINK when content is exactly one URL ([7739090](https://github.com/unishare-oss/unishare/commit/77390903a5c7a286fa1627d7c77b22de4eb51318))
- **chat:** re-decrypt edited messages by comparing ciphertext in cache ([9014439](https://github.com/unishare-oss/unishare/commit/90144391c6e7360417dfc60040ad8b5f48037749))
- **chat:** show lock icon only when E2E encrypted, green with tooltip ([7916cc4](https://github.com/unishare-oss/unishare/commit/7916cc4831b01270a353a4a22317d91a0b8e8ea7))
- **chat:** use content (not linkUrl) to extract URLs in info pane ([a6cc7b1](https://github.com/unishare-oss/unishare/commit/a6cc7b14576576e121c893f78fae7d03a8dd8166))
- **chat:** use message type to display last message in sidebar ([0864567](https://github.com/unishare-oss/unishare/commit/0864567641eb26b6bd1b3cda30a6fccbdcbcd193))
- **chat:** wrap lock icon Tooltip with TooltipProvider ([86730e0](https://github.com/unishare-oss/unishare/commit/86730e021880b877fe8736bd2620705ac032f5d1))
- pass ref object to useHandleLibrary instead of .current ([#52](https://github.com/unishare-oss/unishare/issues/52)) ([fd01c73](https://github.com/unishare-oss/unishare/commit/fd01c73ccce592ae5f3ace525013d0bca231f5d8))
- **web:** disable infinite query for ChatController_getLinkPreview ([14a8026](https://github.com/unishare-oss/unishare/commit/14a802690d46455750ac2071af92060396a19e46))
- **web:** resolve lint warnings in chat components ([039be00](https://github.com/unishare-oss/unishare/commit/039be0047502ceb0c64eb59d0759b05aa7edf3f9))
- **web:** wrap eslint-config-next with fixupConfigRules for ESLint v10 ([a3606ef](https://github.com/unishare-oss/unishare/commit/a3606ef80d7db00af939c47d312d6a0399bcdf0d))

### Features

- **chat:** add E2E encryption lock icon to chat header ([b0a86a7](https://github.com/unishare-oss/unishare/commit/b0a86a7b2968dad634426d1f969f171f7ef00f70))
- **chat:** add encryption upgrade flow and unencrypted indicator ([e6cce41](https://github.com/unishare-oss/unishare/commit/e6cce41c7a738e407c02efae0e68f0a9240543dc))
- **chat:** add link preview API endpoint using link-preview-js ([8355fee](https://github.com/unishare-oss/unishare/commit/8355fee1c25a58d071e4a2ba1dbf037503456c16))
- **chat:** add link preview component for LINK messages ([0ad638f](https://github.com/unishare-oss/unishare/commit/0ad638fba31ee50b1c9c775b5ec1c8a225673943))
- **chat:** E2E encryption + link preview redesign ([#53](https://github.com/unishare-oss/unishare/issues/53)) ([8581cac](https://github.com/unishare-oss/unishare/commit/8581cacaf2b97d2db3080d6a5bcfd67d3acb0b18))
- **chat:** encrypt DM room keys on creation using participants' public keys ([e364d22](https://github.com/unishare-oss/unishare/commit/e364d22734b97dad547bef130c523e75438d61d1))
- **chat:** implement E2E encryption for messages and previews ([18f53e1](https://github.com/unishare-oss/unishare/commit/18f53e1d6220e7664c4dae2fd831ac91b2c85ff4))
- **chat:** long-press context menu on messages (Telegram-style) ([8b77641](https://github.com/unishare-oss/unishare/commit/8b77641477341e2170c04f41d7823c5e162ca5a9))
- **chat:** redesign link preview with WhatsApp-style layout and inline delivery tick ([52c3d96](https://github.com/unishare-oss/unishare/commit/52c3d96960245aee92c78a1941c921ebf40c2c19))
- **chat:** show link preview for URLs embedded in text messages ([9db6e48](https://github.com/unishare-oss/unishare/commit/9db6e487969b29b785b76d3dc0d11bddd1d4aa12))
- **chat:** show strikethrough expired file state in message bubble ([9baf30a](https://github.com/unishare-oss/unishare/commit/9baf30a7b9ae5193228ee18f0682d449cf52f970))
- **chat:** show unread count badge on chat nav item ([2221b25](https://github.com/unishare-oss/unishare/commit/2221b25d89b36b76003a98fcb536ed2ef789f83c))
- **chat:** spring press animation on message bubble ([34c2c31](https://github.com/unishare-oss/unishare/commit/34c2c310a720ca5e68809470dabb5245ed7b9c80))
- **chat:** wire encryptedRoomKeys through create-room and invite-members flows ([f3e792c](https://github.com/unishare-oss/unishare/commit/f3e792c4259acfe5fef600925d54b5ea7933c2e0))
- **crypto:** fix key storage ordering and refactor room key creation API ([1324d69](https://github.com/unishare-oss/unishare/commit/1324d69e719eee9aa3db0616d255036482711734))
- **hooks:** add types ([8057e48](https://github.com/unishare-oss/unishare/commit/8057e48c1b158077de082745e1e9d8bc649231ae))
- **prisma:** add encrypedKey cols for chat encryption ([b4cb177](https://github.com/unishare-oss/unishare/commit/b4cb17751ccecbc739edc3ef5e73a7e09ec9deb9))
- **storage:** allow image uploads as document file type ([df6430e](https://github.com/unishare-oss/unishare/commit/df6430e4f4ba46c7c117f3f617d4060ac71b1668))
- **users:** add public key storage and PATCH me/public-key endpoint ([d4204ce](https://github.com/unishare-oss/unishare/commit/d4204ce463a6a56245893447de654259a009536f))

# [0.18.0](https://github.com/unishare-oss/unishare/compare/v0.17.0...v0.18.0) (2026-04-19)

### Bug Fixes

- **dto:** add response class, prompt-injection guard, and maxLength consistency ([87f92ce](https://github.com/unishare-oss/unishare/commit/87f92cee2a42ea3dfcc8c569cc1bb4b5c31d94ca))
- **posts:** findFirst for soft-delete filter, per-user throttle guard, typed ApiOkResponse ([6e96da1](https://github.com/unishare-oss/unishare/commit/6e96da1af55d430a5d4d49a9a2886c042d6b3713))
- **web:** fix stale closure in usePostAiChat with ref-based message tracking ([f061cda](https://github.com/unishare-oss/unishare/commit/f061cdad974c4b804c3a1b2cbc327e38f88032ba))

### Features

- add AI chat endpoint with per-user rate limiting on posts ([2824f72](https://github.com/unishare-oss/unishare/commit/2824f723ab2956c4bdc38f6d22ea6f1862ab073e))
- add AI chat panel to post detail page ([1e0ea42](https://github.com/unishare-oss/unishare/commit/1e0ea42310ef81a383a24acdf2657eb35043a690))
- install and register @nestjs/throttler ([1f2257b](https://github.com/unishare-oss/unishare/commit/1f2257bae933f5146a4c2dd7f459ae43fdab7f3f))

### Performance Improvements

- **api:** cache extracted file text and use Redis-backed throttler storage ([66b0cc4](https://github.com/unishare-oss/unishare/commit/66b0cc403e268a6f72130d8cc15cea54f6ab659d))

# [0.17.0](https://github.com/unishare-oss/unishare/compare/v0.16.0...v0.17.0) (2026-04-19)

### Features

- **notifications:** add chat message notification support ([d317c95](https://github.com/unishare-oss/unishare/commit/d317c9567ee3bd50669affd79556698819a69d4c))
- **web/notifications:** handle CHAT_MESSAGE type and route to chat room ([77a224c](https://github.com/unishare-oss/unishare/commit/77a224c49e5dd9e4b695cb41022bca0c9c8b5757))

# [0.16.0](https://github.com/unishare-oss/unishare/compare/v0.15.0...v0.16.0) (2026-04-13)

### Features

- **chat:** add seen-by popover for group messages and unify delivery status logic ([3626e39](https://github.com/unishare-oss/unishare/commit/3626e39bf4197f287cef4053c31a04217008c3ea))

# [0.15.0](https://github.com/unishare-oss/unishare/compare/v0.14.0...v0.15.0) (2026-04-12)

### Bug Fixes

- **chat:** remove unused roomId destructure in chat gateway ([061e919](https://github.com/unishare-oss/unishare/commit/061e91979050dee192e2990b5e6bc3be56455a8b))

### Features

- **chat:** add group photo avatar picker to GroupChatDialog ([faad13f](https://github.com/unishare-oss/unishare/commit/faad13fb940f9f38560192c7793531bc35e5cd83))
- **chat:** add invite members endpoint for group rooms ([78dfb4d](https://github.com/unishare-oss/unishare/commit/78dfb4d4329270b56f765491cf49abccc04ab040))
- **chat:** add Zod + RHF validation to GroupChatDialog, extract UserRow/SelectedBadge ([99654c1](https://github.com/unishare-oss/unishare/commit/99654c15de6d08666ea062b140fe3003d17877fa))
- **chat:** enforce max 30 char limit on group name in CreateRoomDto ([e01a6c9](https://github.com/unishare-oss/unishare/commit/e01a6c9a92b0ba938db58977534a21136ceb4669))
- **chat:** fix sidebar name truncation and simplify message preview ([bc9fe49](https://github.com/unishare-oss/unishare/commit/bc9fe492845d58e93bc36e3b16168f8e1313bd70))
- **chat:** group photo upload with presigned URL and S3 cleanup ([5fba2c7](https://github.com/unishare-oss/unishare/commit/5fba2c78693a7eae5ac39d95bb2fa8ed2a529ce5))
- **chat:** invite members UI — rename and extend GroupChatDialog ([6c0eccc](https://github.com/unishare-oss/unishare/commit/6c0eccc5114a1758f6fe36d3c628b31e90c9b298))
- **chat:** system messages for join/leave events ([f36fb8d](https://github.com/unishare-oss/unishare/commit/f36fb8d04bca1f22b55d0149330509d96278f359))
- **contexts:** remove duplicate socket ([3774ac3](https://github.com/unishare-oss/unishare/commit/3774ac3dcfe8e1038673005bdf1f23f619e3524a))

# [0.14.0](https://github.com/unishare-oss/unishare/compare/v0.13.0...v0.14.0) (2026-04-11)

### Bug Fixes

- **chat:** replace setState-in-effect with key-based remount for dialog reset ([a383998](https://github.com/unishare-oss/unishare/commit/a383998bbb37ab0a834c1465dcc53f6957f3f679))

### Features

- **chat:** add group chat support and create group dialog ([984dec6](https://github.com/unishare-oss/unishare/commit/984dec6088779066208619d4e721f30664d17927))
- **chat:** add leave room endpoint with auto-delete when last member ([42cfa6b](https://github.com/unishare-oss/unishare/commit/42cfa6b6c7b6194869623d1e9139b5ab3bbb4fb6))
- **chat:** emit room-read socket event after markAsRead ([54121b7](https://github.com/unishare-oss/unishare/commit/54121b7b95e0f41f91414b371096a2340149bac1))
- **chat:** group chat UI — header, create dialog, conversation start ([9630575](https://github.com/unishare-oss/unishare/commit/9630575223c9de9dbe9632826774dbd24c04e644))
- **chat:** implement seen-by using participant lastReadAt ([7f4b166](https://github.com/unishare-oss/unishare/commit/7f4b1664656e69b2626c9471ebd89527506f20c5))
- **chat:** leave group UI with loading spinner in confirm dialog ([33dc28e](https://github.com/unishare-oss/unishare/commit/33dc28ef7073e81d1fc78f1086ce4c10c890c127))
- **chat:** show new group rooms in sidebar network section ([cab898a](https://github.com/unishare-oss/unishare/commit/cab898acbc551bb9d3362ead3dffe1d5420a7e59))

### Performance Improvements

- **chat:** guard markRoomAsRead to only fire on unseen messages ([5eb9427](https://github.com/unishare-oss/unishare/commit/5eb9427ea594e0044caf9c6c22e34ac007242942))

# [0.13.0](https://github.com/unishare-oss/unishare/compare/v0.12.0...v0.13.0) (2026-04-10)

### Bug Fixes

- **chat:** only show unread divider for received messages, not sent ([9b62790](https://github.com/unishare-oss/unishare/commit/9b627907de677d9de882890a210444083dcd4e2d))
- **chat:** scroll to bottom when typing indicator appears ([edb8e1f](https://github.com/unishare-oss/unishare/commit/edb8e1fefcf6101a9250dca9bef6083221d748e3))
- **chat:** use theme-aware Tailwind classes in typing indicator bubble ([cad8828](https://github.com/unishare-oss/unishare/commit/cad882881b2310f31a2fd42769d040e567857d0a))

### Features

- **chat:** add Redis-backed presence tracking for active/offline status ([fb5d9a9](https://github.com/unishare-oss/unishare/commit/fb5d9a978a64b019d3bab09c16aa67c9e224f8b3))
- **chat:** wire presence into frontend sidebar and chat header ([2883c3c](https://github.com/unishare-oss/unishare/commit/2883c3c7e5b2987d2c4e3a2e363ddb23ba5a0363))

# [0.12.0](https://github.com/unishare-oss/unishare/compare/v0.11.0...v0.12.0) (2026-04-09)

### Bug Fixes

- add multer as direct dependency for memoryStorage import ([7727c80](https://github.com/unishare-oss/unishare/commit/7727c80a8670ffe470c739da5b3526c86346ba99))
- **api:** exclude prisma.config.ts from build to fix TS6059 error ([bdac155](https://github.com/unishare-oss/unishare/commit/bdac1558ca9fa0477ddf9f55ffcab088bbaffdb2))
- **chat-sidebar:** remove unused user variable from useAuth & update file name ([c7765e0](https://github.com/unishare-oss/unishare/commit/c7765e0abab62ca83c495ffcc946b89c74ca01e9))
- **chat:** delay highlight until scroll animation completes ([eaae471](https://github.com/unishare-oss/unishare/commit/eaae4716c61e4e3818c7ab18f72fbd7403fc8bb9))
- **chat:** fix linter error ([568b944](https://github.com/unishare-oss/unishare/commit/568b94472e8865df20d10d1ee8ad35cc80e8713d))
- **chat:** fix message overflow on mobile — constrain bubbles and scale images ([ab0b3c6](https://github.com/unishare-oss/unishare/commit/ab0b3c67ddc523b9160806f68569e8f7f71fe038))
- **chat:** fix socket msg error ([c7d805f](https://github.com/unishare-oss/unishare/commit/c7d805fc04efd04687b8e14a734ae83ededa724e))
- **chat:** override Radix ScrollArea display:table in DetailPane ([69cbf40](https://github.com/unishare-oss/unishare/commit/69cbf40e1af208b981f0d05e303d4abe15b9e93c))
- **chat:** paperclip hover uses primary color ([573eea5](https://github.com/unishare-oss/unishare/commit/573eea583c946e43a310f857924e436f1f9cbd7f))
- **chat:** prevent sidebar flicker when deleting messages ([fed9fed](https://github.com/unishare-oss/unishare/commit/fed9fedbd94965b309436d726ac2b366070768c9))
- **chat:** prevent text overflow in message bubbles ([d10aa5f](https://github.com/unishare-oss/unishare/commit/d10aa5f12eb80371afaf8e6cb92698c123d2e3e4))
- **chat:** remove timestamp overlay from file bubble ([0a4420f](https://github.com/unishare-oss/unishare/commit/0a4420f472ae86bf9d8228a231f9854ad29b8021))
- **chat:** reuse SidebarTypingIndicator in scroll FAB ([cfbc559](https://github.com/unishare-oss/unishare/commit/cfbc5599909f8e3eff40bb1cddb9fffff402bfcf))
- **chat:** truncate long file names in sidebar (add w-full to button) ([c1991bf](https://github.com/unishare-oss/unishare/commit/c1991bff5545a88c21e8054af85252de874f4c4c))
- **chat:** truncate long reply quotes at 80 chars ([9fb10c7](https://github.com/unishare-oss/unishare/commit/9fb10c734d318120d7b0f8c2ffe450e0dd842031))
- **chat:** update other user message bubble background ([c38ddd3](https://github.com/unishare-oss/unishare/commit/c38ddd3438641ff837a690c233bdd4e8f903a2ec))
- **chat:** use portal-based lightbox in info pane ([786ba73](https://github.com/unishare-oss/unishare/commit/786ba7338c852e58e2cb83ebed0c540c585ec7f0))
- **chat:** use setTimeout for state updates to ensure proper rendering after DOM changes ([2de5bf2](https://github.com/unishare-oss/unishare/commit/2de5bf2dc098842a27c9f7c36c676f8c1340e4bc))
- **chat:** use theme-adaptive background for message bubbles ([0238f09](https://github.com/unishare-oss/unishare/commit/0238f093684b6c9a92b824b8480a0b2e214b0e50))
- fetch single university by id instead of full list in sidebar ([9b12ffc](https://github.com/unishare-oss/unishare/commit/9b12ffc57dda7e0336bbe00e80bcec50a93a6164))
- **hook:** fix edit optimistic ui ([c7b7da3](https://github.com/unishare-oss/unishare/commit/c7b7da3d36b779e492e3ed133adf54ab24a75412))
- **hooks:** fix scroll reset hook bug ([dc858b5](https://github.com/unishare-oss/unishare/commit/dc858b5506e00f98a7444a860eb66b132543786f))
- **layout:** stabilize sidebar margins and fix timestamp overflow on font scale ([c12b9eb](https://github.com/unishare-oss/unishare/commit/c12b9ebacaffa3d7c39631eac4fdc63776a1d7c2))
- mark universityId as required: false on client to allow optional signup ([f452e5e](https://github.com/unishare-oss/unishare/commit/f452e5edd4af65f9df7a8e339862d9ccc7593464))
- move consentGivenAt to server-side only via databaseHooks ([250d590](https://github.com/unishare-oss/unishare/commit/250d5909f7e114fdb2737a09b42c496bc288fee4))
- omit universityId from signup payload when not selected ([2637569](https://github.com/unishare-oss/unishare/commit/26375697de13fd7aea34f45e4f67225acdb80671))
- quiz file upload, multer dep, and quizzes tab styling ([2803c6c](https://github.com/unishare-oss/unishare/commit/2803c6c3f8d175d18b76cefa63246c14786dd422))
- throw NotFoundException in universities findById and add ApiNotFoundResponse ([513b493](https://github.com/unishare-oss/unishare/commit/513b4938c514a78a48eb2e3a9835b666f13028b0))
- use memoryStorage for file uploads so buffer is populated ([92fa2c2](https://github.com/unishare-oss/unishare/commit/92fa2c23968d3ae3f5b37c7eed3ea0efb4f215bc))
- **web:** add fontSize to SettingsStore interface ([32815f6](https://github.com/unishare-oss/unishare/commit/32815f6ae0be78064a326b3eb8cbb4e04ce47a56))

### Features

- add university branding with school logo in sidebar ([b9a97ab](https://github.com/unishare-oss/unishare/commit/b9a97ab64b9c24bd038079ed743f28e667c7f8f1))
- **chat:** add ChatMemberGuard and update socket error handling ([78efc7a](https://github.com/unishare-oss/unishare/commit/78efc7a86e149120617b9d537a4184532bc36807))
- **chat:** add date separators between messages ([af4bc9c](https://github.com/unishare-oss/unishare/commit/af4bc9c28a1cb30e198bfd7fed0620f0b24fb804))
- **chat:** add message reply functionality ([322fdb2](https://github.com/unishare-oss/unishare/commit/322fdb21252dfe8b91e93b45342b317a25afa885))
- **chat:** add optimistic UI updates for sidebar on message edit and delete ([76f1b1e](https://github.com/unishare-oss/unishare/commit/76f1b1e46925040def325466cf8c61d2a8c9f8bb))
- **chat:** auto-focus input on edit and replace confirm with custom dialog ([354b09f](https://github.com/unishare-oss/unishare/commit/354b09fcffa9b5d58247211f06d97c31ae0f0be3))
- **chat:** delete S3 assets on message delete ([377ea13](https://github.com/unishare-oss/unishare/commit/377ea13160fc0cd48bca02533df83a1809f2bbd9))
- **chat:** elongate scroll-to-bottom button when showing typing dots ([3de89cc](https://github.com/unishare-oss/unishare/commit/3de89cc5b4c53cd4d0b5039b87e7e44333cdc495))
- **chat:** file sending with Paperclip button (100MB limit) ([0c77dc8](https://github.com/unishare-oss/unishare/commit/0c77dc8033fd3ba080d192f5fdf4076e2c67138d))
- **chat:** framer-motion ring highlight + typing FAB dots ([0b51f1d](https://github.com/unishare-oss/unishare/commit/0b51f1d9e429e1b7896ff672a4fa7f684d1a122a))
- **chat:** handle soft delete on frontend with parent reference updates ([6b5c6b7](https://github.com/unishare-oss/unishare/commit/6b5c6b7866d2d317f39b0ef67837391036ea1afe))
- **chat:** image lightbox portal + edit caption support ([c2f8e1b](https://github.com/unishare-oss/unishare/commit/c2f8e1b8b80eb52225979d48ab1fbd0f314cc953))
- **chat:** image sending via paste, drag-drop, file picker with caption modal ([5350680](https://github.com/unishare-oss/unishare/commit/53506806a1d88519e90f3efd67281b8e27bf50bc))
- **chat:** implement edit and delete message functionality in backend ([4f6b008](https://github.com/unishare-oss/unishare/commit/4f6b008d04f22c5e43c46d15fbc08129a4699bb5))
- **chat:** implement layered reply bubble stacking and reply button ([a51011e](https://github.com/unishare-oss/unishare/commit/a51011e9a586c54db5a11b308c2e98e97f259f85))
- **chat:** implement message edit and delete in frontend with optimistic UI ([6289956](https://github.com/unishare-oss/unishare/commit/62899564e086461767659e3b59a645d74ad81bcb))
- **chat:** implement soft delete for messages ([6d0751a](https://github.com/unishare-oss/unishare/commit/6d0751acfb68a8d5f34410411a693193a4cf21f7))
- **chat:** last-seen position, unread divider, send auto-scroll ([7475944](https://github.com/unishare-oss/unishare/commit/74759442a285b623512d71679bb989ad39df334f))
- **chat:** make edited indicator symmetrical ([7d930e2](https://github.com/unishare-oss/unishare/commit/7d930e27e8d88f6f697416b79044417e078d263f))
- **chat:** migrate hardcoded px font sizes to rem for font-scale support ([378cb3a](https://github.com/unishare-oss/unishare/commit/378cb3a4f009d8f36ac147d497089c3eceffe638))
- **chat:** overhaul message reply effect ([f45fa27](https://github.com/unishare-oss/unishare/commit/f45fa2794c03e98b5029f81abace984400caa0f7))
- **chat:** personalized reply labels and dynamic bubble widths ([b6baa12](https://github.com/unishare-oss/unishare/commit/b6baa127347285b2b4334d27d8908170d0bebe57))
- **chat:** replace 📷 emoji with ImageIcon in reply/edit context bar ([7ced58b](https://github.com/unishare-oss/unishare/commit/7ced58b9ea3fadd8ec2eefcc993c65ea6d21aaaa))
- **chat:** show expired files with strikethrough in info pane ([7095f94](https://github.com/unishare-oss/unishare/commit/7095f94d20b3b1cf9c7d4a24bcab1ba4395d2c5f))
- **chat:** soft delete messages - disappear from timeline, show 'Message deleted' in reply quotes ([d415ea4](https://github.com/unishare-oss/unishare/commit/d415ea464b05ca3fcf727b587736974ba774a05e))
- **chat:** soft delete messages - disappear from timeline, show 'Message deleted' in reply quotes ([398f9f1](https://github.com/unishare-oss/unishare/commit/398f9f14162814973ce06f2386d0d2375feff723))
- **chat:** style file bubble flush like image+caption pattern ([403624e](https://github.com/unishare-oss/unishare/commit/403624ed3daab292d853fe5c942545efcbd242ca))
- **chat:** telegram-style delete animation with framer-motion ([6512db3](https://github.com/unishare-oss/unishare/commit/6512db34e5423b3515b2211cc678afd69cce31bf))
- **chat:** timestamp outside bubble on hover, edited always visible ([d028ae4](https://github.com/unishare-oss/unishare/commit/d028ae47d215e7161b6fc8cc3825c81eae3803bf))
- **prisma:** implement soft delete in schema ([ecaa406](https://github.com/unishare-oss/unishare/commit/ecaa406c6aa8b2bf9f0a1cf714fb0c7baaefcad6))

# [0.11.0](https://github.com/unishare-oss/unishare/compare/v0.10.0...v0.11.0) (2026-04-07)

### Bug Fixes

- **users:** address PR [#38](https://github.com/unishare-oss/unishare/issues/38) review comments ([ff2ff34](https://github.com/unishare-oss/unishare/commit/ff2ff348a0585e29f298b44c551df1ce98a6cf16))

### Features

- **auth:** protect last auth method unlink + allow different email linking ([cd5f6e8](https://github.com/unishare-oss/unishare/commit/cd5f6e867b8b07e6c09c6e4309315adaaa9f5898))

# [0.10.0](https://github.com/unishare-oss/unishare/compare/v0.9.2...v0.10.0) (2026-04-05)

### Bug Fixes

- fetch single university by id instead of full list in sidebar ([9480558](https://github.com/unishare-oss/unishare/commit/9480558f0ec87db582d46f145ce6a0646405af21))
- mark universityId as required: false on client to allow optional signup ([3feac43](https://github.com/unishare-oss/unishare/commit/3feac43d8e135d6e55f9f7c1e5a5b901c74e3288))
- move consentGivenAt to server-side only via databaseHooks ([ec3c5a0](https://github.com/unishare-oss/unishare/commit/ec3c5a03c176c889a81671150d73669180645dc2))
- omit universityId from signup payload when not selected ([1ff182b](https://github.com/unishare-oss/unishare/commit/1ff182bd3f6ce721fc9623fda16746426843f422))
- throw NotFoundException in universities findById and add ApiNotFoundResponse ([abebb0d](https://github.com/unishare-oss/unishare/commit/abebb0d4369b86a9c033e3ddd53d4fcda65509ac))

### Features

- add university branding with school logo in sidebar ([909956f](https://github.com/unishare-oss/unishare/commit/909956f305ad2fbdd1596fc1fdcb18ec2832235a))

## [0.9.2](https://github.com/unishare-oss/unishare/compare/v0.9.1...v0.9.2) (2026-04-05)

### Bug Fixes

- add multer as direct dependency for memoryStorage import ([6f61cfc](https://github.com/unishare-oss/unishare/commit/6f61cfc033f0bd03ac33b5d4d992cf53a5ccd82e))
- quiz file upload, multer dep, and quizzes tab styling ([3940541](https://github.com/unishare-oss/unishare/commit/39405418c9ec90c6cf8b03cf8d840a854f76a495))

## [0.9.1](https://github.com/unishare-oss/unishare/compare/v0.9.0...v0.9.1) (2026-04-05)

### Bug Fixes

- use memoryStorage for file uploads so buffer is populated ([a6f3bd6](https://github.com/unishare-oss/unishare/commit/a6f3bd6118eed51e1fd54df493b9d48e6d9174ef))

# [0.9.0](https://github.com/unishare-oss/unishare/compare/v0.8.1...v0.9.0) (2026-04-05)

### Bug Fixes

- load Express.Multer types via tsconfig types field instead of per-file imports ([4b68d77](https://github.com/unishare-oss/unishare/commit/4b68d776dda993c95c4ff50b521001560bfab9f8))
- pin eslint to v9 for eslint-plugin-react compatibility ([4067f7f](https://github.com/unishare-oss/unishare/commit/4067f7fe4da70a740617737ae99e52701bcb8099))
- remove useless isAnonymous initial assignment ([5e4a078](https://github.com/unishare-oss/unishare/commit/5e4a0787e4b16f2b4a2901646720bb98283f989a))
- resolve LCP image warnings and TypeScript 6 build errors ([0976d25](https://github.com/unishare-oss/unishare/commit/0976d257a835caf3f813a6901f56e9a01e556ec1))
- use Multer['File'] type instead of unused Express.Multer.File ([7466c81](https://github.com/unishare-oss/unishare/commit/7466c8141a1a60c24cb5e6190cbc185632b01b18))

### Features

- **chat:** improve message preview truncation in sidebar ([a857ca6](https://github.com/unishare-oss/unishare/commit/a857ca6f709c4713577cd6fba38a69ae0d3835ee))
- **profile:** fix user account deletion ([de267c2](https://github.com/unishare-oss/unishare/commit/de267c28fb0e9483ef9204279f23e860f80c7eb1))
- **profile:** implement dialog useState for tracking error msg ([c268f8d](https://github.com/unishare-oss/unishare/commit/c268f8d444edaa479cc034cecc254d6e4bf4e80b))

## [0.8.1](https://github.com/unishare-oss/unishare/compare/v0.8.0...v0.8.1) (2026-04-05)

### Bug Fixes

- load Express.Multer types via tsconfig types field instead of per-file imports ([372ca13](https://github.com/unishare-oss/unishare/commit/372ca13db0c0a5eee5741f2711fe0f267b3e4904))
- pin eslint to v9 for eslint-plugin-react compatibility ([6aa6cf7](https://github.com/unishare-oss/unishare/commit/6aa6cf79f787511e9ef95cf4f3fb03eead0ea0b7))
- remove useless isAnonymous initial assignment ([6cc0e3b](https://github.com/unishare-oss/unishare/commit/6cc0e3b36b548e74fc0e308729fc3a8a2c19542b))
- resolve LCP image warnings and TypeScript 6 build errors ([553f6ec](https://github.com/unishare-oss/unishare/commit/553f6ec4d11545d23bea4acbd3b66c508a8f301a))
- use Multer['File'] type instead of unused Express.Multer.File ([e142f04](https://github.com/unishare-oss/unishare/commit/e142f04f7474abd791ff17544a607fec4a8d94ec))

# [0.8.0](https://github.com/unishare-oss/unishare/compare/v0.7.0...v0.8.0) (2026-04-05)

### Features

- **canvas:** add excalidraw library support with zustand persistence ([b4bce5b](https://github.com/unishare-oss/unishare/commit/b4bce5b3918a425f090194c5712ac8ae6d457d74))

# [0.7.0](https://github.com/unishare-oss/unishare/compare/v0.6.3...v0.7.0) (2026-04-05)

### Bug Fixes

- clear feed store department filter when user updates department ([223336f](https://github.com/unishare-oss/unishare/commit/223336f00a7b286e6a162d6ee7adf0c3f3b6c472))
- consent validation + remove past papers references ([e1d28ab](https://github.com/unishare-oss/unishare/commit/e1d28ab14c57aea22bef8d306729d5da072aab23))
- correct export fetch URL to use Next.js proxy ([efe60d3](https://github.com/unishare-oss/unishare/commit/efe60d39845cbd95535b52a27b6ac0c682253943))
- emit typing indicator on every keystroke instead of once ([93de19d](https://github.com/unishare-oss/unishare/commit/93de19d04d81d2a8ffbdc261e87230dfeb42061c))
- external link removal, description newlines ([adfcfe4](https://github.com/unishare-oss/unishare/commit/adfcfe42d10d36bc52a8fb9748231ce086840141))
- **feed:** exclude hidden dept filter from activeFilterCount ([c677f32](https://github.com/unishare-oss/unishare/commit/c677f327e14c08e9928fc69f54fe4c8ebef1645d))
- make chat sidebar scrollable on desktop ([4633b9b](https://github.com/unishare-oss/unishare/commit/4633b9b2136ffd2dbf66844195dac195f145bc85))
- optimistic collection toggle and consistent DELETE responses ([bb581f7](https://github.com/unishare-oss/unishare/commit/bb581f7cf2657274744f7ef4b7364e5f1b58ff81))
- prevent duplicate room creation by checking local cache first ([9d42aaa](https://github.com/unishare-oss/unishare/commit/9d42aaaaa12262fcea81925d2afc82cd71a5c855))
- register TrendingScheduler and run on startup ([374be7d](https://github.com/unishare-oss/unishare/commit/374be7d8d441c1fbd42e11726bb699648ccc92be))
- remove bottom padding from chat window ([fa9ada0](https://github.com/unishare-oss/unishare/commit/fa9ada0045fe957a09c5529a90ea38af3267d83e))
- remove invalid side prop from DrawerContent ([970c406](https://github.com/unishare-oss/unishare/commit/970c406b2b5c1b9b35bf7e3068492ea9d8fa301c))
- resolve React ref linter error in chat room page ([32e6c7f](https://github.com/unishare-oss/unishare/commit/32e6c7f18fa65bb8756ea3c531de4b26f74cbfb8))
- restore searchVector trigger and include course code in FTS ([5e86b72](https://github.com/unishare-oss/unishare/commit/5e86b7285ffe916bc34333f8a71b71a1a8fc4e60))
- **unified-chat-window:** simplify disconnected banner logic to fix build ([1040555](https://github.com/unishare-oss/unishare/commit/1040555ad5a62ec8606da62655ecaf65c6ef7329))
- update indicator status scroll ([f60f5aa](https://github.com/unishare-oss/unishare/commit/f60f5aa42e1a2d14f1561682496ebd1591d421fe))
- use full user profile object instead of session user ([0be5218](https://github.com/unishare-oss/unishare/commit/0be52183882b9c86e5882e692eee815fdd5980d1))
- **web:** improve mobile chat UI and info pane animations ([0a33a88](https://github.com/unishare-oss/unishare/commit/0a33a889e23224850bd8af7812ebeb19733eab4c))
- **web:** specify page as infinite query param for admin reports endpoint ([07ee59b](https://github.com/unishare-oss/unishare/commit/07ee59b3f058d7bfc6591be91a513df4b78ec735))
- **web:** switch global infinite query param from cursor to page ([12c2ac5](https://github.com/unishare-oss/unishare/commit/12c2ac5f76673fed6877c86ad41609cf2dedd4dd))

### Features

- add collection picker to bookmark button ([96f9017](https://github.com/unishare-oss/unishare/commit/96f9017697b553b530f172e7efdeb3953b37945c))
- add feedback button to mobile More sheet ([98e6b54](https://github.com/unishare-oss/unishare/commit/98e6b549f776af1786818fab87d501a2d0799e71))
- add PDPA compliance (consent, data export, privacy policy) ([499e485](https://github.com/unishare-oss/unishare/commit/499e485650ea0dc9369dc53ebca5c3af27b87e72))
- add typing indicator WebSocket handler ([228342f](https://github.com/unishare-oss/unishare/commit/228342f78bbf51d2750e3562a389a2b9fbb69075))
- **api:** split DM and Group creation endpoints ([a7e2fbf](https://github.com/unishare-oss/unishare/commit/a7e2fbf23c3809a6cb36a3c59a212cf28778f531))
- assignment disclaimer + shorten consent label ([689abc2](https://github.com/unishare-oss/unishare/commit/689abc28a3e79435558b0ca77848ab0cf70b1b8b))
- **chat:** add socket debugging and fix socket prop passing ([67e7154](https://github.com/unishare-oss/unishare/commit/67e7154182df255c94443399e30b10dccb52895d))
- **chat:** auto-scroll to bottom on initial load ([7997979](https://github.com/unishare-oss/unishare/commit/79979792f64d446d1e3c0f53a273bbc5fabb640b))
- **chat:** improve real-time messaging and sidebar updates ([c58cab7](https://github.com/unishare-oss/unishare/commit/c58cab79cec31cdd9fbcbc82f68ef7eb66f05029))
- **chat:** remove group dto ([f9def6b](https://github.com/unishare-oss/unishare/commit/f9def6bd0e6c0893d036e9b44b2262e1971eafd9))
- feedback and bug report system ([98bd3d4](https://github.com/unishare-oss/unishare/commit/98bd3d4739ea7fe5a7bf234cffb27f208d804730))
- hide filter options when trending is selected ([5c3eb89](https://github.com/unishare-oss/unishare/commit/5c3eb8994aa0eaecdaecfe1f4b08287244c92f11))
- hide mobile nav bar when inside a chat room ([4d4e79e](https://github.com/unishare-oss/unishare/commit/4d4e79e06d034b68a96aff8480e0481ff792c461))
- **hook:** comment out optimistic msg update ([f54332b](https://github.com/unishare-oss/unishare/commit/f54332b800af5ed3704bfded79a900f0eaee6604))
- integrate typing indicator with proper types ([8c3f4e6](https://github.com/unishare-oss/unishare/commit/8c3f4e6667d78a3c0be0461492e4f2647b671c5e))
- invalidate sidebar on new message notification ([72a3943](https://github.com/unishare-oss/unishare/commit/72a3943c7ff321d319e3afcc738d3f60326eda76))
- remove past exams filter from feed filter strip ([8457a19](https://github.com/unishare-oss/unishare/commit/8457a190a2df9490c0bae18486e8fa5b36c44a3d))
- **web:** update chat to use new DM endpoint with optimistic updates ([0fab12c](https://github.com/unishare-oss/unishare/commit/0fab12c7a91c7b1aa88f3112b9b2efc9903679c4))

## [0.6.3](https://github.com/unishare-oss/unishare/compare/v0.6.2...v0.6.3) (2026-04-04)

### Bug Fixes

- **collab:** add deterministic id tie-breaker to fractional index sort ([#24](https://github.com/unishare-oss/unishare/issues/24)) ([82d264b](https://github.com/unishare-oss/unishare/commit/82d264b5761d988376296615536cb3326da4ff96))

## [0.6.2](https://github.com/unishare-oss/unishare/compare/v0.6.1...v0.6.2) (2026-04-04)

### Bug Fixes

- **collab:** replace yElementOrder Y.Array with fractional index sorting ([1aa8b2d](https://github.com/unishare-oss/unishare/commit/1aa8b2de83ad30f00195998226f0ac6405a45c68))

## [0.6.1](https://github.com/unishare-oss/unishare/compare/v0.6.0...v0.6.1) (2026-04-03)

### Bug Fixes

- **post:** match skeleton and content container width to prevent layout shift ([4ce1fec](https://github.com/unishare-oss/unishare/commit/4ce1fec44d72b4d9efaf98002c07f1474fc3c16b))

# [0.6.0](https://github.com/unishare-oss/unishare/compare/v0.5.0...v0.6.0) (2026-04-03)

### Bug Fixes

- **auth:** allow moderators to moderate comments ([1067db1](https://github.com/unishare-oss/unishare/commit/1067db1cd6511d746a032c36468b85d0759c3789))
- **post-card:** guard against null course on post card ([7ef395e](https://github.com/unishare-oss/unishare/commit/7ef395ef40dbc005c8f65b7dca392fbceebaabfd))
- **quiz:** allow null explanation in results type ([5de1d8c](https://github.com/unishare-oss/unishare/commit/5de1d8c608ade91b2fd5ed1460d8cd14706a0b39))
- **quiz:** correct average score calculation using valid session count ([cf2c502](https://github.com/unishare-oss/unishare/commit/cf2c5024f91a0473a9dd6089fd5088849ff8751d))
- **quiz:** remove setState-in-effect and impure Date.now in useState ([4fcfeff](https://github.com/unishare-oss/unishare/commit/4fcfeff36087ea4c89fc5ea847ffedb6b626b87d))
- **saved:** invalidate saved posts query on unsave ([e12dd85](https://github.com/unishare-oss/unishare/commit/e12dd85ab63e8144d1dba09f4b71094e85f99489))
- **trending:** full PostEntity shape, guard null course/files in post-card ([c4c4e90](https://github.com/unishare-oss/unishare/commit/c4c4e90e8bffb99016665158fefe6bba694e5cfc))
- **trending:** remove double-wrap, return result directly for interceptor ([c7f8f28](https://github.com/unishare-oss/unishare/commit/c7f8f28fb9ac2c41dd1eeaabd71724c773f431c7))

### Features

- **admin:** add From Post source toggle on quiz generation page ([d4770a5](https://github.com/unishare-oss/unishare/commit/d4770a520afd3b52023a1c88f9f9f679413fb079))
- **ai:** extend summary service for quiz generation ([1256b6b](https://github.com/unishare-oss/unishare/commit/1256b6b9dfa593f898b703b5cc7df4cf6e22c27a))
- **api:** add DELETE /quizzes/:id endpoint ([a555298](https://github.com/unishare-oss/unishare/commit/a555298b9733be641ecef214b22beef4aea96b68))
- **api:** add quiz and study material schema models ([2c69954](https://github.com/unishare-oss/unishare/commit/2c699540d7c374e702dfe007b0320187e82c9b91))
- **api:** migration for quiz models ([65575a7](https://github.com/unishare-oss/unishare/commit/65575a724062a46b52b99f68c28c44b1e68e2804))
- **api:** quizzes module with generation, sessions, and listing ([6aa164c](https://github.com/unishare-oss/unishare/commit/6aa164c79c70805a8ea00b46b949ce115008f1f4))
- **api:** register quiz module ([0962e36](https://github.com/unishare-oss/unishare/commit/0962e36692fe646a1a56f4260eeeba602555ec0f))
- **mobile-nav:** swipeable drawer, full admin items, quizzes icon ([d39d1da](https://github.com/unishare-oss/unishare/commit/d39d1dab5e160ba678afb98b9981fc6c0f546893))
- **posts:** add hasSummary filter to post listing ([9c41a9b](https://github.com/unishare-oss/unishare/commit/9c41a9b24f9bb45a316f5b5b05e5c82fa231f7c5))
- **posts:** expand post page width when sidebar is collapsed ([3dbc9c4](https://github.com/unishare-oss/unishare/commit/3dbc9c474920a9819f61a08cfed6d409c7927064))
- **quiz:** add delete button for admins on quiz page ([617cdf4](https://github.com/unishare-oss/unishare/commit/617cdf465f9bcdd9f5b39f3d222191bcc805054a))
- **quiz:** add generate-from-post endpoint using post AI summary ([f96f7f0](https://github.com/unishare-oss/unishare/commit/f96f7f0ccc91374c71ff4c1905a61feb9974f63e))
- **share:** add ShareDialog component & add share func ([40e6fe1](https://github.com/unishare-oss/unishare/commit/40e6fe128d84d0c8396e61fc17f64b940ce84db7))
- **sidebar:** collapsible sidebar with grouped nav and notification placement ([f068597](https://github.com/unishare-oss/unishare/commit/f06859706ce80aeb73816a75fde584c26db76ea8))
- **web:** quiz components and game hook ([e9bb0f1](https://github.com/unishare-oss/unishare/commit/e9bb0f15a2270c19e739ece5aa0a6431b787df91))
- **web:** quiz pages — admin generation, browse, play, and results ([6689155](https://github.com/unishare-oss/unishare/commit/6689155c45930f8878c7abe4640b66a303c944cb))

### Performance Improvements

- **quiz:** O(1) question lookup via Map, atomic createMany+update in transaction ([6c9ebf8](https://github.com/unishare-oss/unishare/commit/6c9ebf8dde7d4b855f4267bbd91c7f821c696de2))

# [0.5.0](https://github.com/unishare-oss/unishare/compare/v0.4.2...v0.5.0) (2026-04-01)

### Bug Fixes

- remove duplicate version heading from release notes ([112e874](https://github.com/unishare-oss/unishare/commit/112e874241b77703b938aeae20e62a11181d701d))
- remove duplicate version headings from changelog page ([7585a9c](https://github.com/unishare-oss/unishare/commit/7585a9c5f75852171e3bd80d8f544f988e829463))

### Features

- add link to GitHub release for each version ([323da18](https://github.com/unishare-oss/unishare/commit/323da18c9545f7be40f6ca71ba7ca9c129867263))

## [0.4.2](https://github.com/unishare-oss/unishare/compare/v0.4.1...v0.4.2) (2026-04-01)

### Bug Fixes

- resolve linting errors in changelog page ([7a567f5](https://github.com/unishare-oss/unishare/commit/7a567f5312e8697afeb7cc8a9efdf85dcf83d0be))

## [0.4.1](https://github.com/unishare-oss/unishare/compare/v0.4.0...v0.4.1) (2026-04-01)

### Bug Fixes

- use useWatch instead of form.watch for React Compiler compatibility ([d91c26c](https://github.com/unishare-oss/unishare/commit/d91c26ccc9c7fccaa2263f991a3c11957ef60f0c))

# [0.4.0](https://github.com/unishare-oss/unishare/compare/v0.3.0...v0.4.0) (2026-04-01)

### Bug Fixes

- **02-01:** fix TypeScript cast in spec for mocked auth api methods ([52ba7d0](https://github.com/unishare-oss/unishare/commit/52ba7d096d2d38605adbf4f58a3459bdad3f3500))
- **03-search-tagging:** resolve linting errors and verify build ([f6653f5](https://github.com/unishare-oss/unishare/commit/f6653f597f70c45e341114977ac4032c9e3ac426))
- **04:** correct better-auth cookie name in gateway middleware and tests ([a4180ee](https://github.com/unishare-oss/unishare/commit/a4180ee005899d479870b469548c84bcc69d9c13))
- **04:** remove dead yElements.observe noop from collab-context ([f801b87](https://github.com/unishare-oss/unishare/commit/f801b8790f5f1d32068b1afa7532fccd590ed4ae))
- **04:** resolve checker blockers in plans 02, 03 and validation ([9c9b599](https://github.com/unishare-oss/unishare/commit/9c9b599b0e99f14e00fbe7a8fb57c02267255c5f))
- **05:** clear presence state on disconnect ([886ae86](https://github.com/unishare-oss/unishare/commit/886ae86a2c79030d642ef561c3f755146d92bbd5))
- **05:** update payload limit ([008e531](https://github.com/unishare-oss/unishare/commit/008e531b9bda75345f175ffb26eedda1003af3b2))
- **06-01:** update gateway specs to use getDoc/resetIdleTimer and mock saveSnapshot/getSnapshot ([8f10f7b](https://github.com/unishare-oss/unishare/commit/8f10f7b70b08425311a6ab51b62d230775fcae9f))
- **06-03:** start at step 0 with pre-filled file instead of jumping to FILES step ([0975169](https://github.com/unishare-oss/unishare/commit/09751699ebcfa4b57d52686cdb0f866d06b37818))
- **07-03:** radio+label in flex-col layout for proper stacking in SettingsPopover ([fe03a1a](https://github.com/unishare-oss/unishare/commit/fe03a1abeddc22c414db893be789d2462a19f03e))
- **08-02:** connecting popup, visibility menu, card polish, modal polish ([ad3d583](https://github.com/unishare-oss/unishare/commit/ad3d58347ebad1ceb9033f15ec8fc31f2585dced))
- **09-01:** add RoomEntity return type to toRoomResponse for TS inference ([0ca22ff](https://github.com/unishare-oss/unishare/commit/0ca22ffc72b7f83259d94f43eb4a9580b11de3f0))
- **09:** revise plans based on checker feedback ([742e9b1](https://github.com/unishare-oss/unishare/commit/742e9b1647e2bce65368943245c8efc90f2d0c17))
- **09:** update createRoom test to expect hasPassword in response shape ([a83bf00](https://github.com/unishare-oss/unishare/commit/a83bf0090ad64f69df3214d214dba6ee77e83d26))
- actually remove externalUrl when cleared in edit post ([da29a16](https://github.com/unishare-oss/unishare/commit/da29a16ef1699fdb84d6530b5daf554849a1e3a9))
- add explicit string type to ChatRoomEntity name and imageUrl ([76fce28](https://github.com/unishare-oss/unishare/commit/76fce28dc1ea2a778b04ff9bb6bed2fed962a4bf))
- add socket error UI feedback in chat ([eb20839](https://github.com/unishare-oss/unishare/commit/eb20839345105c63058b6a76ebdacd5485af6450))
- **ai-summary.service.ts:** update bullet point guidelines and increase LLM call limit ([6068ac9](https://github.com/unishare-oss/unishare/commit/6068ac91ab82c986eb171e8733c591e87ea60478))
- **ai-summary.service.ts:** update bullet point guidelines and increase LLM call limit ([6a1391f](https://github.com/unishare-oss/unishare/commit/6a1391fcb3cc53aea293eaff5df9af8c008e1858))
- allow empty externalUrl when editing a post ([6310bf4](https://github.com/unishare-oss/unishare/commit/6310bf433b1b85f62215dc04089478561e6d96d1))
- allow null externalUrl in posts repository type ([c426165](https://github.com/unishare-oss/unishare/commit/c426165723562beb62788677000de6fcd78aa30b))
- **api:** disable helmet CSP on API server ([55c6c4e](https://github.com/unishare-oss/unishare/commit/55c6c4eea6c3bd78a03b004445512301fff71cf8))
- **auth,collab:** fix WebSocket auth for cross-subdomain production setup ([d760436](https://github.com/unishare-oss/unishare/commit/d760436d862f4c1867d8ade4704ef75efcc955a4))
- **canvas:** correct sign-in route on private board gate to /login ([b15f542](https://github.com/unishare-oss/unishare/commit/b15f5429b9adcfde5e7f83720ddc87f03d03807d))
- **canvas:** memo ExcalidrawWrapper, fix unchanged guard, stable props ([66e0c00](https://github.com/unishare-oss/unishare/commit/66e0c007aad8409f295b13ff874cac33f5272bce))
- **canvas:** skip Yjs writes when elements unchanged ([887d07e](https://github.com/unishare-oss/unishare/commit/887d07e9e493c5b8f76d102c42dc176727602afc))
- **chat:** fix optimistic ui update for room ([f7e0723](https://github.com/unishare-oss/unishare/commit/f7e0723a5a09941924b55fef198785885b9a5c50))
- check chunk PUT response status and drop Content-Type from multipart parts ([d1f7b83](https://github.com/unishare-oss/unishare/commit/d1f7b83d690377cf0b79a487679e871ae29e9b98))
- **collab,docker:** fix NEXT_PUBLIC_API_URL baked into web image at build time ([32c5f92](https://github.com/unishare-oss/unishare/commit/32c5f92b7443aed42e7e8cca35626e96ba660f8f))
- **collab.gateway.ts:** update session token cookie name to match backend changes ([48334ca](https://github.com/unishare-oss/unishare/commit/48334ca2abc0f5ab54740bdb9bcecb77079c5470))
- **collab:** fix multi-user canvas sync via Y.Map + relay buffering ([47e160d](https://github.com/unishare-oss/unishare/commit/47e160d5c0888c4549be0c798eae279ed7375bfe))
- **collab:** invalidate room query after visibility update so radio reflects new state ([e286bf4](https://github.com/unishare-oss/unishare/commit/e286bf4594a8a17f230d33f33a1a9f27ef82b46e))
- **collab:** replace useRef with useState for ydoc/yElements to avoid render-time ref access ([4613038](https://github.com/unishare-oss/unishare/commit/46130380bd3010bc0e852cfbc57198fa3e7613e9))
- **collab:** resolve anon session on join via cookie instead of missing Bearer token ([65fe1f7](https://github.com/unishare-oss/unishare/commit/65fe1f74288ec591f7d47ad03f96db3040de0d05))
- **collab:** split context to prevent ExcalidrawWrapper re-renders ([61384de](https://github.com/unishare-oss/unishare/commit/61384dee250a033c6c7c07be7e05c503a1cd2663)), closes [hi#frequency](https://github.com/hi/issues/frequency)
- collect ETags browser-side via R2 CORS instead of ListParts ([5b6ab4b](https://github.com/unishare-oss/unishare/commit/5b6ab4b2290400c552f46bbd7e4cd77d17e014f2))
- consent validation + remove past papers references ([313f77b](https://github.com/unishare-oss/unishare/commit/313f77b41108d899938b962ee9c5fc1f997b377c))
- correct export fetch URL to use Next.js proxy ([2331e44](https://github.com/unishare-oss/unishare/commit/2331e44e473bb5841b39a9c3a1aa9e633e79f5d0))
- do nothing if search not found and user press enter ([2fe148d](https://github.com/unishare-oss/unishare/commit/2fe148de4dd1b4b6481ca406009c73a633f05220))
- do nothing if search not found and user press enter ([e20120c](https://github.com/unishare-oss/unishare/commit/e20120c5ce94a2368240e2d4a2b0214c9bd7df58))
- **docker:** restore API_URL env var for next.config rewrites ([8cb980f](https://github.com/unishare-oss/unishare/commit/8cb980fc23369344827d8e6c0283a7da2e7c0533))
- enable scrolling in sidebar navigation ([2fdc529](https://github.com/unishare-oss/unishare/commit/2fdc529b9dd7c870e4cdcbe797b8221d12296056))
- exclude anonymous users from admin list and stats count ([f90f292](https://github.com/unishare-oss/unishare/commit/f90f292106bf9099261c727ad8d0ec3303b059d9))
- external link removal, description newlines ([207e6df](https://github.com/unishare-oss/unishare/commit/207e6df2bec3a36e2569b1a43bf6d6fa9e058cef))
- extract DropdownFilters to separate file to fix react-hooks/static-components lint error ([89e257a](https://github.com/unishare-oss/unishare/commit/89e257a747a816a91115606a85aa7765d8e168cf))
- **feed:** typing in search clears tag URL param so user can override tag filter ([9584c20](https://github.com/unishare-oss/unishare/commit/9584c20f4fa9104e7146ca86f0551cb43008dc2b))
- **feed:** update openapi spec with moduleNumber filter param ([b751d01](https://github.com/unishare-oss/unishare/commit/b751d0115cb2912716efaa4aaf6af97a3d3b220d))
- **feed:** update URL param instantly on keystroke, debounce only the search API call ([177c0cb](https://github.com/unishare-oss/unishare/commit/177c0cb14a36b177e1541d9634b5de4357191c7d))
- **filter-strip.tsx:** update div class to use sticky positioning ([76f92e0](https://github.com/unishare-oss/unishare/commit/76f92e01fd007b9e5df3419b70e6dc5d5f9cefbc))
- fix lint errors ([eb89ea5](https://github.com/unishare-oss/unishare/commit/eb89ea5b7c331de36b9e09f7c6e68dd743fda989))
- hide regen button once summary is generated ([fc58164](https://github.com/unishare-oss/unishare/commit/fc58164cde25045f8f530be30f9d2cd64eb5e985))
- hide regen button once summary is generated ([ea82d90](https://github.com/unishare-oss/unishare/commit/ea82d90f69358e2908b8ed9580c3ae0f8e26e8a0))
- hide regenerate summary button until header is hovered ([5707a33](https://github.com/unishare-oss/unishare/commit/5707a33f670408146fa13dd9a478450f8a0d39d8))
- highlight Feed nav item on /feed route ([3352139](https://github.com/unishare-oss/unishare/commit/3352139f094b9c25c72da0186b87a2f6bff257bb))
- improve Open Graph meta tags for Facebook link previews ([5ae1acd](https://github.com/unishare-oss/unishare/commit/5ae1acd35967692a97ac32684bc59d68d10e5682))
- improve skeleton visibility with subtle stone color ([69e1f76](https://github.com/unishare-oss/unishare/commit/69e1f766ebb479b6f495931ba3ee9b301eac4b90))
- increase uploadId MaxLength to 1024 for S3 multipart upload IDs ([71c0aca](https://github.com/unishare-oss/unishare/commit/71c0acafbf911f406d4a58feb8350706f360f276))
- invalidate rooms cache after DM creation so sidebar updates ([75d0d55](https://github.com/unishare-oss/unishare/commit/75d0d553d85a8de4fddca36714e34574be6aad88))
- **lint:** remove unused vars and escape apostrophe in report-row ([5237175](https://github.com/unishare-oss/unishare/commit/5237175977bee3438cfd4c6d46a70683f13dd2f9))
- **lint:** resolve all lint errors — Suspense for useSearchParams, no-any types, setState-in-effect ([e01cde2](https://github.com/unishare-oss/unishare/commit/e01cde226070b55002277280154d4fc091e3bf95))
- move AI summary generation to post header, only when no summary exists ([56ace60](https://github.com/unishare-oss/unishare/commit/56ace60e2ab2513ec90c107e4aa96212aa9a51dc))
- move setShowDisconnected(false) to async callback to satisfy lint ([85cc82f](https://github.com/unishare-oss/unishare/commit/85cc82f2352c3f2587aaecdf03bd351aed9497a5))
- only disable send during room creation, not per-message send ([afbf389](https://github.com/unishare-oss/unishare/commit/afbf3895ac0078659e283373a5449c8d92d16245))
- only show disconnected banner after 5s offline ([937f3ab](https://github.com/unishare-oss/unishare/commit/937f3ab37db6fe4e1b22fcb5696fb89cd0c34729))
- optimistic collection toggle and consistent DELETE responses ([9e3e049](https://github.com/unishare-oss/unishare/commit/9e3e0491d9f517ecbe6b25acbb3121156607a902))
- **page.tsx, cursor-overlay.tsx:** address TypeScript eslint warnings ([7598e8d](https://github.com/unishare-oss/unishare/commit/7598e8d7cfa28f480268f6426eb1406aacfa4f70))
- pass APP_URL as build arg for og:image metadataBase ([e9b4ca3](https://github.com/unishare-oss/unishare/commit/e9b4ca38e9ae80d3ca4c59a3d5a9ad4ea904d529))
- **post-card:** stop click propagation on report dialog to prevent Link navigation ([c4a3871](https://github.com/unishare-oss/unishare/commit/c4a387102f636ed95f7bf5b5372b28332104edfe))
- prevent infinite fetch loop with loading gate ([4626a0c](https://github.com/unishare-oss/unishare/commit/4626a0ca459b6dbaee73ed3ad1a7153e8dd1a4a7))
- prevent stale dot drawings in canvas collab ([961190a](https://github.com/unishare-oss/unishare/commit/961190a5a866d28b6597de5e3a64bb6069d05a03))
- **prisma:** correct reconciliation migration SQL for generated column ([bfb65c7](https://github.com/unishare-oss/unishare/commit/bfb65c7295a66a649a38322b6a40cf089f299b62))
- **profile:** truncate long email on mobile with full text on hover ([e01a7c7](https://github.com/unishare-oss/unishare/commit/e01a7c7411cb6081104b6196a07d57317bef2c1a))
- proxy multipart chunks through API to avoid CORS/ETag issues ([ee436fb](https://github.com/unishare-oss/unishare/commit/ee436fb646aeb6caf105d7f4aa63aff0374dc2a2))
- register TrendingScheduler and run on startup ([05ea5e4](https://github.com/unishare-oss/unishare/commit/05ea5e4a273c1232e9e271e35dbe44510c4459f9))
- remove bottom padding from chat window ([ee3ac35](https://github.com/unishare-oss/unishare/commit/ee3ac35f5bc76c2d1dd04ea110b8f8b43202f551))
- remove duplicate file content in upload-post-file.ts ([d805327](https://github.com/unishare-oss/unishare/commit/d805327a279a18321047b18c7f7d8d043de43663))
- remove polling, show static unavailable state for missing summary ([d9f32e5](https://github.com/unishare-oss/unishare/commit/d9f32e58a5bbf4174e7dc26bce76add0b2afdf94))
- remove polling, show static unavailable state for missing summary ([510effb](https://github.com/unishare-oss/unishare/commit/510effbe4a8d8b23594577c22c1badec8b187b2c))
- remove reconnect toast, banner handles reconnect state ([779960b](https://github.com/unishare-oss/unishare/commit/779960b3a9b7b3b19b7f372bf03aac5a3e33c77c))
- replace nested <a> with <button> in RequestCard to fix hydration error ([01ae483](https://github.com/unishare-oss/unishare/commit/01ae48343188ac81838bb928d96fa446b518e043))
- **reports:** soft-delete post on approval and allow moderator access ([2a13a01](https://github.com/unishare-oss/unishare/commit/2a13a016eeb48efde3fb9ce03c4999c3f32b502e))
- **reports:** use UserRole.ADMIN enum instead of lowercase 'admin' string ([07a1a11](https://github.com/unishare-oss/unishare/commit/07a1a11354a87557b1dcad7191016bfe703c8c74))
- resolve critical chat bugs ([7f541b2](https://github.com/unishare-oss/unishare/commit/7f541b2fe2dfcd2afbbac8bebeb49c1c14822dca))
- resolve FollowsService method name and duplicate DTO errors ([5a51201](https://github.com/unishare-oss/unishare/commit/5a51201a14b0d7596e22aa9001c32f1790d0048e))
- resolve lint and build errors in post-summary and lists page ([6787fb3](https://github.com/unishare-oss/unishare/commit/6787fb34c8cc6d97bc6c55eb3bc6e399637331de))
- resolve lint and build errors in post-summary and lists page ([44d8f59](https://github.com/unishare-oss/unishare/commit/44d8f59115ac055e68148a55424f6c8e1b8bec49))
- resolve TagsService dependency injection in PostsModule ([4850db1](https://github.com/unishare-oss/unishare/commit/4850db19ac3258f8124f23878988b2e97d53272c))
- resolve TS error in post layout - template literal is never nullish ([2c0f6e6](https://github.com/unishare-oss/unishare/commit/2c0f6e60e35093ea0a0bd07d83195202f1e6ee8e))
- resolve web build errors from missing Swagger type decorators ([7fa2bad](https://github.com/unishare-oss/unishare/commit/7fa2bad757c9fbd972bc34ba6be4ffb667c5ca5b))
- resolve web build errors from missing Swagger type decorators ([6a1a224](https://github.com/unishare-oss/unishare/commit/6a1a2244db31773fad46f8085a55ab17ba5454e7))
- restore searchVector trigger and include course code in FTS ([f98b147](https://github.com/unishare-oss/unishare/commit/f98b1472946abbdadb6d16987959f6e1cf72d49a))
- revert externalUrl type to string, keep empty-string-to-null in service ([1d3fdcc](https://github.com/unishare-oss/unishare/commit/1d3fdcc145222732532cd4bb17f2505abdf05a78))
- **search-tagging:** address code review findings ([980d8cd](https://github.com/unishare-oss/unishare/commit/980d8cd627f17995b93b6e993a53faff9f0a4bc5))
- **search-tagging:** correct validateTag test examples to match regex spec ([1bef771](https://github.com/unishare-oss/unishare/commit/1bef771fff23b4d1a9e8ecf334371922c3f4098c))
- **search:** avoid tsvector deserialization by fetching IDs then posts; fix tags validation ([6c1a20c](https://github.com/unishare-oss/unishare/commit/6c1a20c144c5c94b4da2ddec92103a658cf6cb4b))
- **search:** guard suggestions?.map against undefined before first fetch resolves ([6acfa5d](https://github.com/unishare-oss/unishare/commit/6acfa5d02372ef39225c91534ad5d07741de73c8))
- **security:** redirect non-owners away from post edit page ([3159408](https://github.com/unishare-oss/unishare/commit/315940800bb659c27f7e44492ce6b5a4b4d21649))
- show other participant's name for DM rooms in sidebar ([eb30629](https://github.com/unishare-oss/unishare/commit/eb3062919e74c68dc4c044b47ef72b1f0d3526d8))
- skip Content-Type header for FormData requests in customFetch ([5799cd2](https://github.com/unishare-oss/unishare/commit/5799cd2347e038471b28190823a988d7ba7d8547))
- summarize all supported files when post has multiple attachments ([a76f5c3](https://github.com/unishare-oss/unishare/commit/a76f5c3cad9ddff7496dde8373d1b723f37f5247))
- summarize all supported files when post has multiple attachments ([ad24271](https://github.com/unishare-oss/unishare/commit/ad24271715c465f66b5e56a1ded5d30970e83e7d))
- **tags:** add error logging to applyTags; commit pending tag on blur in TagInput ([1f1a245](https://github.com/unishare-oss/unishare/commit/1f1a2457dde8b14fe555fea0e469cac49f72a566))
- **tags:** include tags in post responses and update OpenAPI spec ([4dc1604](https://github.com/unishare-oss/unishare/commit/4dc16042b853cef3554fe95b80ae530880929586))
- **tags:** re-fetch post after applyTags so create/update responses include tags ([c4d742e](https://github.com/unishare-oss/unishare/commit/c4d742efe8b3cbd5670310686425f38c5c8bb75f))
- **tags:** replace nested Link with button in post-card to avoid invalid nested anchors ([291f060](https://github.com/unishare-oss/unishare/commit/291f060e5cdb76dceb66ab8dc5773d2667e15653))
- **tags:** show all tags on feed card instead of truncating to 4 ([1009bf5](https://github.com/unishare-oss/unishare/commit/1009bf59cfeca456740a57246735583bf2c1b1f5))
- **tags:** use design tokens in TagInput dropdown and loading state ([206fd2e](https://github.com/unishare-oss/unishare/commit/206fd2e85fc6051b78a26a4ed7bc3ca5f5d94a6e))
- **tasks:** prune anon users by session expiry, not creation date ([a06b6d2](https://github.com/unishare-oss/unishare/commit/a06b6d24d2c1fec9488e89c9f268eeed6fbd7793))
- **unified-chat-window:** simplify disconnected banner logic to fix build ([323ab53](https://github.com/unishare-oss/unishare/commit/323ab5346a7d7d647bdc3a067d29cc6f64894e8f))
- use bg-muted for chat skeletons ([f7a432a](https://github.com/unishare-oss/unishare/commit/f7a432a0bd0f5f7062425f6d4701f401e67215cd))
- use bg-muted for chat skeletons ([803e951](https://github.com/unishare-oss/unishare/commit/803e9512c1418e73f456eeaefeb48c12cdc11829))
- use existing tags in prompt and temperature 0 for consistent ai tagging ([ff969e3](https://github.com/unishare-oss/unishare/commit/ff969e39ae0b2590fc78f200d539dcbf5daa6378))
- use existing tags in prompt and temperature 0 for consistent ai tagging ([41669a2](https://github.com/unishare-oss/unishare/commit/41669a2dcb2942154016c37929fe71288114f625))
- use id as cursor field for message pagination ([2d72cc6](https://github.com/unishare-oss/unishare/commit/2d72cc6fcb84d97250aaee7b06b891d57675ab1a))
- use ListParts to get ETags server-side instead of browser headers ([8212310](https://github.com/unishare-oss/unishare/commit/821231041c53fb37356629267eabac539eeb6adf))
- use server-side APP_URL for metadataBase to resolve og:image correctly ([d20ecf3](https://github.com/unishare-oss/unishare/commit/d20ecf3e0c04a82860479a83d9ef4fa0c00629c9))
- use string type for ListParts PartNumberMarker (AWS SDK v3) ([9ee5ccf](https://github.com/unishare-oss/unishare/commit/9ee5ccf02b492d76ad629a88e50afc6d6b4d0fc0))
- **web:** improve mobile chat UI and info pane animations ([7578a9f](https://github.com/unishare-oss/unishare/commit/7578a9fe1226369965887be5e4561c00edfb0423))
- **web:** specify page as infinite query param for admin reports endpoint ([1dc9388](https://github.com/unishare-oss/unishare/commit/1dc93889d920522e5b19cede56113996fd9cc1cc))
- **web:** switch global infinite query param from cursor to page ([d91aa5a](https://github.com/unishare-oss/unishare/commit/d91aa5ad00076fa5aa62dd462a54a96c7404bdd5))

### Features

- **01-01:** add Room model migration ([4df6a8e](https://github.com/unishare-oss/unishare/commit/4df6a8e190b48f0248d84afff7ec645887217428))
- **01-01:** scaffold CollabModule with room CRUD endpoints ([7ddeb15](https://github.com/unishare-oss/unishare/commit/7ddeb15b091f9776efe8531514ed91bfe11bd0a3))
- **02-01:** add guest identity schema fields, anonymous auth plugin, and display name generator ([5182fe4](https://github.com/unishare-oss/unishare/commit/5182fe4cd276ac13785dc88f8d49a33d9a4e3663))
- **02-01:** implement POST /rooms/:slug/join endpoint with anonymous session creation ([978f695](https://github.com/unishare-oss/unishare/commit/978f695978a8be08afec4e10ed99ed5e2fc8e04c))
- **02-02:** add pruneAnonymousUsers cron to TasksService with unit tests ([6760c5c](https://github.com/unishare-oss/unishare/commit/6760c5c3e9dc1f4f465a8e22e926c412901ac8f2))
- **03-01:** install WebSocket deps, add CollabGateway and CollabRoomService, wire IoAdapter ([27b75e9](https://github.com/unishare-oss/unishare/commit/27b75e933285157f4ea8d6694f4c7993931fbb2a))
- **03-search-tagging:** add search and tagging endpoints to PostsController ([f7f811f](https://github.com/unishare-oss/unishare/commit/f7f811f0d3c7db357d473693f770f4adf90db19c))
- **03-search-tagging:** add Tag and PostTag models with FTS tsvector ([bd7870e](https://github.com/unishare-oss/unishare/commit/bd7870e38c6615a9ba40da7468a81570fb5c9523))
- **03-search-tagging:** create frontend search and tag components ([aadd4aa](https://github.com/unishare-oss/unishare/commit/aadd4aaea89c37fdeef5fa6654c6787a6b6d9e62))
- **03-search-tagging:** create Tags module and register in AppModule ([09d38ac](https://github.com/unishare-oss/unishare/commit/09d38ac2c56ceb49ef837658a84082e8b9d13844))
- **03-search-tagging:** extend Post DTOs to support tags ([7146e83](https://github.com/unishare-oss/unishare/commit/7146e8371058bf9ef4ec7f9cda5f558d650b1996))
- **03-search-tagging:** extend PostsService with search and tagging ([634f301](https://github.com/unishare-oss/unishare/commit/634f301004275fd9a4d290b20b5def34a1501136))
- **03-search-tagging:** implement TagsService with CRUD and autocomplete ([7be1a55](https://github.com/unishare-oss/unishare/commit/7be1a55611f4c25c7401e3ade14adff8addb4d23))
- **04-01:** canvas route shell with join-first flow, header, and dependencies ([4ec1ec7](https://github.com/unishare-oss/unishare/commit/4ec1ec722cd403e32421bb7ee5fa476b618b9329))
- **04-02:** add vitest config and CollabProvider sync logic unit tests ([48fd094](https://github.com/unishare-oss/unishare/commit/48fd094b12d17a534dd4b8a54d710ec2fe511e36))
- **04-02:** create CollabProvider context with socket.io and Yjs wiring ([2a66d0d](https://github.com/unishare-oss/unishare/commit/2a66d0d002ee0d22f81102573aec1618528f6da3))
- **04-03:** wire Excalidraw with two-way Yjs sync into canvas route ([30bd235](https://github.com/unishare-oss/unishare/commit/30bd23567a083142fba464fe57941581b5105b50))
- **04-trending-reporting:** add frontend components, hooks, and E2E tests ([18b568e](https://github.com/unishare-oss/unishare/commit/18b568ef44a47eee0176645fdddb9a479738540e))
- **04-trending-reporting:** add GET /posts/trending endpoint ([18a7a78](https://github.com/unishare-oss/unishare/commit/18a7a7857ae137a2e8f712b582fb893bbb80f85a))
- **04-trending-reporting:** add trending and reporting schema models ([3c149d2](https://github.com/unishare-oss/unishare/commit/3c149d2872c27891082aff2718e47bfc13a723c1))
- **04-trending-reporting:** add trending scheduler for 5-minute refresh ([2c27c34](https://github.com/unishare-oss/unishare/commit/2c27c34b27ac4c99f38d39c16656c92a3cfdd4c2))
- **04-trending-reporting:** apply migration for trending and reporting tables ([774aa3d](https://github.com/unishare-oss/unishare/commit/774aa3df18dc3eefcf3910ce95138316d571b084))
- **04-trending-reporting:** create reports module with service and controllers ([fb5e78d](https://github.com/unishare-oss/unishare/commit/fb5e78d99bf8706ccd3ec74fd16ee17107567336))
- **04-trending-reporting:** create trending service and module ([5443851](https://github.com/unishare-oss/unishare/commit/544385144fc506a58dfe4ef8b69ea3ce2e3677eb))
- **04-trending-reporting:** extend post entity with trending and publication status ([95891fe](https://github.com/unishare-oss/unishare/commit/95891fefc3c695c40a1a0f4d8916f3f21aa51242))
- **05-01:** extend CollabGateway with cursor-move relay and participant events ([90e5cd2](https://github.com/unishare-oss/unishare/commit/90e5cd2bbe289a6ee006920dbe5099fcc3ea4fda))
- **05-01:** extend gateway spec with participant tracking tests ([621e6bf](https://github.com/unishare-oss/unishare/commit/621e6bf21cb3e46d043af1282bbad655dc2c30ac))
- **05-02:** implement PRESENCE_COLORS and hashToColorIndex with TDD ([592c156](https://github.com/unishare-oss/unishare/commit/592c1566ca2b3b13135463ecc73f387c0a8e8318))
- **05-02:** implement sceneToOverlay coordinate conversion with TDD ([8c48db8](https://github.com/unishare-oss/unishare/commit/8c48db820bcd1b442173e97078e47501121f3fc7))
- **05-03:** extend CollabContext with presence state, socket listeners, and throttled cursor emit ([e7a8835](https://github.com/unishare-oss/unishare/commit/e7a8835cd668354e6cc47dec43726785bffa502a))
- **05-04:** add ParticipantAvatars to header and wire CursorOverlay ([cf94abc](https://github.com/unishare-oss/unishare/commit/cf94abcdfc1c0b24a0bbf70ef29cd4d97bffa15f))
- **05-04:** create RemoteCursor and CursorOverlay components ([3e4389d](https://github.com/unishare-oss/unishare/commit/3e4389d68eb23db11214edc273809344ce854be6))
- **05-polish-testing:** add admin role verification to all admin endpoints ([3216d6c](https://github.com/unishare-oss/unishare/commit/3216d6c1b892d5d30b42eb3f51fe9a4881993f2e))
- **05-polish-testing:** add soft-delete filtering helper to PostsService ([77e55fb](https://github.com/unishare-oss/unishare/commit/77e55fb671197b3da033da3d4541db0a1e7506e0))
- **06-01:** add snapshot persistence to CollabRepository and CollabRoomService ([40d3fe5](https://github.com/unishare-oss/unishare/commit/40d3fe52632c06316eae57d556cc66c26d79d92b))
- **06-01:** wire gateway for async getOrCreate, resetIdleTimer, and extend unit tests ([4728870](https://github.com/unishare-oss/unishare/commit/4728870ba9347f0b344d810080c29e91fc9f88fa))
- **06-02:** export dropdown in canvas header with PNG, PDF, and Post to UniShare ([074baed](https://github.com/unishare-oss/unishare/commit/074baed76283d404f403301e7e7a3b79ca70bded))
- **06-02:** race condition fix, isAnonymous plumbing, and export-utils.ts ([18b155e](https://github.com/unishare-oss/unishare/commit/18b155e43896c17c369c166d64643b29033412c3))
- **06-03:** add postToUniShare utility and wire canvas header handler ([3e13592](https://github.com/unishare-oss/unishare/commit/3e135924d8b2641c3772579cfde3566a3ac82bbc))
- **06-03:** pre-fill exported board PNG in posts/new wizard via sessionStorage ([8eb6872](https://github.com/unishare-oss/unishare/commit/8eb6872a500ccc1fffefeea309691625c516356c))
- **07-01:** add RoomVisibility enum, PATCH /rooms/:slug, ownerId in joinRoom ([8717457](https://github.com/unishare-oss/unishare/commit/87174579e97942d01606a1f0518f28f4cd2433d0))
- **07-02:** add isViewOnly guard and PRIVATE room block to collab gateway ([31d4945](https://github.com/unishare-oss/unishare/commit/31d4945acf4f313ed5c939bb1915e61cbfc3aa20))
- **07-03:** 403 private gate, isViewOnly/ownerId/userId through context, Excalidraw viewModeEnabled ([ef94ce3](https://github.com/unishare-oss/unishare/commit/ef94ce3d24e23a3f97d91bdbf62d9c806700a7cd))
- **07-03:** owner-only SettingsPopover with visibility radio group and copy link ([182177e](https://github.com/unishare-oss/unishare/commit/182177e727eea4fa69dc9317d05db2cb586ad105))
- **08-01:** add GET /rooms, DELETE /rooms/:slug, extend PATCH /rooms/:slug with title ([df94fc8](https://github.com/unishare-oss/unishare/commit/df94fc82c427381dbecf1992a6ad134a64a2ffa8))
- **08-02:** boards hub page — nav wiring, room cards, create modal, empty state ([714ca9c](https://github.com/unishare-oss/unishare/commit/714ca9ccb7381f36abc035047fb3770050a9d95c))
- **09-01:** install bcryptjs, add passwordHash schema, extend DTOs/entity/repository ([5f44b16](https://github.com/unishare-oss/unishare/commit/5f44b1609f71fea547a1f4acc11c233e1a1693cf))
- **09-01:** service password logic, controller @Body, unit tests (TDD) ([8235dda](https://github.com/unishare-oss/unishare/commit/8235dda130819da1ac12c30caa56d70f8151f820))
- **09-02:** password gate on canvas page + shake animation CSS ([dbd722b](https://github.com/unishare-oss/unishare/commit/dbd722b15cdcf66d29cebf1e1f39ddb417964c50))
- **09-02:** settingsPopover password section + roomCard badge + boards page prop ([b973381](https://github.com/unishare-oss/unishare/commit/b973381274cbcb8a2a6720dbdc8c2b6be3f41875))
- **09:** add visibility and password fields to create board dialog ([78e2419](https://github.com/unishare-oss/unishare/commit/78e241940f3416fc7f7f90a0196b6da5cb040414))
- add /feed route, redirect / → /feed, fix 404 back link ([cafd7cf](https://github.com/unishare-oss/unishare/commit/cafd7cfd3cb7264e61737230e746e05a3961046a))
- add active indicator to chat sidebar items ([7aacdbe](https://github.com/unishare-oss/unishare/commit/7aacdbe09966456c5894c1c89eff92d5ab9521a3))
- add AI content screening to flag problematic posts before moderation ([e244605](https://github.com/unishare-oss/unishare/commit/e244605404e7b6cecdf8d5841a78279d5095972c))
- add AI content screening to flag problematic posts before moderation ([a54cc09](https://github.com/unishare-oss/unishare/commit/a54cc092ce76239c15470ea2b0e47b4733d58190))
- add ai post summarization with multi-provider support ([d750241](https://github.com/unishare-oss/unishare/commit/d7502414f58f9b4c9b8b42a4f5e061840bf81632))
- add ai post summarization with multi-provider support ([47738f8](https://github.com/unishare-oss/unishare/commit/47738f86d5d1300745bcd71df4f1a20c0962dd3c))
- add animated page transitions to chat routes ([f967ab5](https://github.com/unishare-oss/unishare/commit/f967ab5a1e30770b798b1a879b16a114e1966bdd))
- add Chat | Unishare page title ([5c75ea9](https://github.com/unishare-oss/unishare/commit/5c75ea9d7fb3d384d30888c3f3213d71a1d3edb5))
- add Chat | Unishare page title ([45433f2](https://github.com/unishare-oss/unishare/commit/45433f2240222b3d543afa6b195d5698cd55f0fc))
- add collection picker to bookmark button ([54ba3a7](https://github.com/unishare-oss/unishare/commit/54ba3a7899e2bc720a67bf0ac8a817aabd788371))
- add feedback button to mobile More sheet ([a5d77d9](https://github.com/unishare-oss/unishare/commit/a5d77d9a9ee510dcbbad0c7ddbe580e0724b4d71))
- add followers/following dialog, lists tab, followingCount on profile ([0a9eeb1](https://github.com/unishare-oss/unishare/commit/0a9eeb1f0a3f157ee3dc71e3a99465d98744c1f2))
- add followers/following dialog, lists tab, followingCount on profile ([1fec697](https://github.com/unishare-oss/unishare/commit/1fec69788f10b5744391b4d5333911382febe730))
- add followingCount, public reading lists by user endpoint ([f63fb03](https://github.com/unishare-oss/unishare/commit/f63fb031cb86744c3c262a61ec8e9426c6239ad3))
- add followingCount, public reading lists by user endpoint ([3f9edb6](https://github.com/unishare-oss/unishare/commit/3f9edb6e0adf78d98ce48c501c2bd2d59b1cbcf5))
- add font size control UI to appearance settings ([81ea92a](https://github.com/unishare-oss/unishare/commit/81ea92a109e1b8d8b3a078461461e14fe769f306))
- add optimistic UI updates for rooms when sending messages ([6cc5377](https://github.com/unishare-oss/unishare/commit/6cc5377d33d9b776591e49d2ac505c94ab9fe0b7))
- add PDPA compliance (consent, data export, privacy policy) ([e4a2d86](https://github.com/unishare-oss/unishare/commit/e4a2d8690dc3d4736238a89b26d6c5f3b70de4fa))
- add reading lists module (backend) ([b953ac2](https://github.com/unishare-oss/unishare/commit/b953ac2daffa9f1403a5e2948aaa0659bdbf85a0))
- add reading lists module (backend) ([2f2e4f9](https://github.com/unishare-oss/unishare/commit/2f2e4f939ed8cf7d5b7f0cb545b1392296f9ef7c))
- add reading lists ui with sidebar, edit, delete ([ace512e](https://github.com/unishare-oss/unishare/commit/ace512e54357506934063c984ef0a5458abdeee6))
- add reading lists ui with sidebar, edit, delete ([ab71a41](https://github.com/unishare-oss/unishare/commit/ab71a418a18cd4d2499f1d4a8b73fd4d53455ed7))
- add video upload type to storage service ([1332c7f](https://github.com/unishare-oss/unishare/commit/1332c7faee5dba1a75999b12e4f07e3ad9bf5fe2))
- **admin:** reports dashboard with approve/dismiss actions ([cb76334](https://github.com/unishare-oss/unishare/commit/cb763341392cd4ed850f332ab87e5a5d3ed7f6c2))
- animate AI summary with Framer Motion ([fe20054](https://github.com/unishare-oss/unishare/commit/fe20054915e30eae77c27e4795f37aea05e728f7))
- animate AI summary with Framer Motion ([0815fcb](https://github.com/unishare-oss/unishare/commit/0815fcbb72bff00ef02963090cb79f34188a177e))
- assignment disclaimer + shorten consent label ([66a68f7](https://github.com/unishare-oss/unishare/commit/66a68f7f6df806d00995ce7f8e9a18d56b222a45))
- auto-render URLs as links in comments ([c29375b](https://github.com/unishare-oss/unishare/commit/c29375b08790789c2bce58e4892abfb12a15f957))
- auto-render URLs as links in post descriptions ([b7ee7ad](https://github.com/unishare-oss/unishare/commit/b7ee7ad89b69b0a80096af99a57291c8446b0e5b))
- auto-tag posts using LLM after summarization ([5ed07f8](https://github.com/unishare-oss/unishare/commit/5ed07f86bd820d040848e8538ad4d20a9790729b))
- auto-tag posts using LLM after summarization ([f8b7593](https://github.com/unishare-oss/unishare/commit/f8b7593821b3bc1fccc2fbd1964a1478b6ab3904))
- background upload for large files (>10MB) ([4c7031e](https://github.com/unishare-oss/unishare/commit/4c7031e7840431286fe0557c30ee6e5a99808b5b))
- **boards:** add password management functionality for rooms and update visibility descriptions ([5efbb49](https://github.com/unishare-oss/unishare/commit/5efbb49afaa146eb854089657cb1bde6a9d456a2))
- **chat :** implement chat sidebar ([b3862b9](https://github.com/unishare-oss/unishare/commit/b3862b9eeb42fc1c4d28a3bb3165fdccbabcc4f4))
- **chat :** implement chat test ([9f940af](https://github.com/unishare-oss/unishare/commit/9f940af92d03756531b590322bba2337fbeab3ce))
- **chat :** implement repository layer for chat ([360c682](https://github.com/unishare-oss/unishare/commit/360c6822fdae89ba26ce632a95f1c7574ad2fe57))
- **chat-window:** implement link rendering in messages and add info pane toggle functionality ([bb0ee88](https://github.com/unishare-oss/unishare/commit/bb0ee88eb621cac7a6f3968254c47754eda54949))
- **chat:** add timeout for disconnecting func ([b1da907](https://github.com/unishare-oss/unishare/commit/b1da907df5fdc98df1fe3b8c97789e0315cfe2b2))
- **chat:** change date format for clear UI ([5ae48b4](https://github.com/unishare-oss/unishare/commit/5ae48b4b19c5c70163169500536ed92c76c885d1))
- **chat:** implement basic controller layer ([71d212b](https://github.com/unishare-oss/unishare/commit/71d212ba018837ddb3f8d93464119cdce06bbf98))
- **chat:** implement chat header comp ([4f8dcce](https://github.com/unishare-oss/unishare/commit/4f8dcce1e2232494478b685d40851cedfe2e9683))
- **chat:** implement chat module ([287e7a5](https://github.com/unishare-oss/unishare/commit/287e7a5e53d458b738efbe27ab0020a56385c596))
- **chat:** implement chat page ([32f016e](https://github.com/unishare-oss/unishare/commit/32f016e6f2e6c807fe4430543dff4ca5e6374a53))
- **chat:** implement create init msg in room creation ([b57f29f](https://github.com/unishare-oss/unishare/commit/b57f29ff83640924ae9d456b86ef0fd5712294fe))
- **chat:** implement event emiiter in chat ([3b0e4ba](https://github.com/unishare-oss/unishare/commit/3b0e4bab20efa65bb6ed599f1b65418d177f300e))
- **chat:** implement room guard ([e6729f0](https://github.com/unishare-oss/unishare/commit/e6729f0a1cd09d2cb506b08b652a0a408e2da6d8))
- **chat:** implement service layer for chat ([0430257](https://github.com/unishare-oss/unishare/commit/043025787b66b644c92797ea90f348c3c9e2c15c))
- **chat:** implement unified chat window for both new and existing room ([3995220](https://github.com/unishare-oss/unishare/commit/399522082a2f3d5b9a3b12b6286973567d59a8ae))
- **chat:** make entites the same as types ([301e4ba](https://github.com/unishare-oss/unishare/commit/301e4baf98d1bebfd128bbe76abd9f8807588141))
- **chat:** set up chat gateway ([51f1e3b](https://github.com/unishare-oss/unishare/commit/51f1e3b93987d1d80a8de381a047d12a1315f592))
- **collab:** broadcast room visibility changes to connected clients in real time ([88e2326](https://github.com/unishare-oss/unishare/commit/88e23260a569543fb1afe6a95853b159c46a7ea9))
- **collab:** crdt-safe Y.Map element storage ([1fb5753](https://github.com/unishare-oss/unishare/commit/1fb575367cfdb9a5e4e2af2b43ddc470f75983eb))
- **common:** implement paginate-cursor helper function ([f2092d8](https://github.com/unishare-oss/unishare/commit/f2092d8f482d9a6cbefc4972b9b808a172934fc9))
- comprehensive SEO improvements ([2ed7607](https://github.com/unishare-oss/unishare/commit/2ed760721e39089856108b45f302d23a9b7371d1))
- consolidate DM routing via GET /rooms/dm/:userId ([fb5298f](https://github.com/unishare-oss/unishare/commit/fb5298f1b24aec523e3e9b37a4312abc6e997716))
- **course-step:** add searchable dropdown with auto-highlighted result ([6a2e9b9](https://github.com/unishare-oss/unishare/commit/6a2e9b999e0ab553eec8b042c07f716eb0deb52a))
- **course-step:** add searchable dropdown with auto-highlighted result ([0b95ed1](https://github.com/unishare-oss/unishare/commit/0b95ed1e0b8f51f0cc2da6f51206c14ebb1ed40e))
- **dto:** create dto for chat module ([21f6328](https://github.com/unishare-oss/unishare/commit/21f6328538a1833a83aba25eccbd9758c8e3af28))
- **dto:** implement dto for swagger ([3171b90](https://github.com/unishare-oss/unishare/commit/3171b900af844801ccbd6a6cfc1faa43c283aef4))
- enable infinite query generation in orval config ([f1d03c5](https://github.com/unishare-oss/unishare/commit/f1d03c5479faeeb71ee7a3adccf19f6030e6208c))
- **entities:** impelment chat entity for swagger ([151195e](https://github.com/unishare-oss/unishare/commit/151195e1246417683a656d468db3755092bf9ab7))
- **feed:** add module number filter (backend + frontend) ([c8b0de2](https://github.com/unishare-oss/unishare/commit/c8b0de2bcc3462e215d5f49550cf9aa8f1ed9526))
- feedback and bug report system ([64890b8](https://github.com/unishare-oss/unishare/commit/64890b8f8cd323a5259d5511c83c986f5f99700b))
- **feed:** paginate feed with 10 posts per page and windowed page buttons ([99e7df9](https://github.com/unishare-oss/unishare/commit/99e7df93f0e58e0042fe5510e56861e88acc25df))
- **feed:** sync search query to URL as ?q= param in real time ([406133f](https://github.com/unishare-oss/unishare/commit/406133f8869d454a78bdca3a5a56ee6d87fad15d))
- **feed:** wire trending sort and report dialog into feed UI ([16b8d49](https://github.com/unishare-oss/unishare/commit/16b8d490fc9df2aae4a8550d7b30b0b0830f0b8f))
- **filters:** implement ws filter ([7ce51f6](https://github.com/unishare-oss/unishare/commit/7ce51f6ee904a2cf69744c34d69485761153f2ef))
- **follows:** implement followers and following endpoints ([7806657](https://github.com/unishare-oss/unishare/commit/78066577e90ee9dead9a4ae7b35b6ee2a516a5d7))
- **font:** update font families in globals.css and layout.tsx ([1739858](https://github.com/unishare-oss/unishare/commit/173985861fc5b0a9bd6260af28ea16e39a332802))
- **guards:** update chat room guard ([e3104cb](https://github.com/unishare-oss/unishare/commit/e3104cb976849e73f5d67509e54f996dcf1d02eb))
- hide mobile nav bar when inside a chat room ([5516692](https://github.com/unishare-oss/unishare/commit/5516692c40aa20bd2c0bac8af180da9502c3f572))
- **hooks:** add type in lastMessage ([c8866bd](https://github.com/unishare-oss/unishare/commit/c8866bdb745277c89a6e40765085a431e059b5fa))
- implement global font size system with Zustand ([85c5810](https://github.com/unishare-oss/unishare/commit/85c58106cf12536fe8c5ebf028a6d6852b88e984))
- implement infinite scroll for chat messages ([5a7d5e9](https://github.com/unishare-oss/unishare/commit/5a7d5e941f521a92fd4d2aface1834f6cdb9a4de))
- integrate FontSizeProvider into app layout ([df008e2](https://github.com/unishare-oss/unishare/commit/df008e276717166cd1b503d9db45062004615733))
- multipart upload for large files ([8952eff](https://github.com/unishare-oss/unishare/commit/8952effdd29236571169979e988d1ba9206d474d))
- **nav:** replace chat right pane with sidebar mode, add mobile More sheet with full nav ([3031159](https://github.com/unishare-oss/unishare/commit/303115954127eb1313af9b39e6922067cdb07821))
- optimistically insert DM room into sidebar on creation ([776e55d](https://github.com/unishare-oss/unishare/commit/776e55daddf100928d14ee5e998d1ed650c1086b))
- **orval:** add tsconfig in orval config ([8fab613](https://github.com/unishare-oss/unishare/commit/8fab61378083131240f079d207ac246394a62c66))
- polish post detail page ([dbfa26f](https://github.com/unishare-oss/unishare/commit/dbfa26fa80dba7c5b118ebcbeac058d68e7f983f))
- polish post detail page ([8d95205](https://github.com/unishare-oss/unishare/commit/8d952057a17158a6eeba96c28765ad9282665bd2))
- preserve scroll position when loading older messages ([6ae99e3](https://github.com/unishare-oss/unishare/commit/6ae99e3e50a45c3ff3ed185bc5dd781b6d81d2cd))
- **prisma:** add chat system models for DM and Group chats ([96e9159](https://github.com/unishare-oss/unishare/commit/96e9159c4bbede25fe7ec4c2b926895b3e9a1ccf))
- re-enable chat in frontend nav ([71f8934](https://github.com/unishare-oss/unishare/commit/71f89349347ebfeb326ca10c43b1297042ca01f0))
- re-enable chat in frontend nav ([25621c4](https://github.com/unishare-oss/unishare/commit/25621c4d18309ffd9693fd4f923f5cc362a64d64))
- refine AI summary — shadcn Collapsible + Framer Motion + backend guard ([f91cd9a](https://github.com/unishare-oss/unishare/commit/f91cd9a34d13a533c1c88417b97cc2b9cff047fb))
- refine AI summary — shadcn Collapsible + Framer Motion + backend guard ([1d0c802](https://github.com/unishare-oss/unishare/commit/1d0c80214d793927292eaf9d77f01eb42376c084))
- remove past exams filter from feed filter strip ([c4c009e](https://github.com/unishare-oss/unishare/commit/c4c009e20f231a8fdb648d74af35c9f28d8a6c32))
- **search:** include tag name matches in full-text search results ([24ed008](https://github.com/unishare-oss/unishare/commit/24ed008ab694eb49be3ba824ab1dc4e2f20d446e))
- **search:** keyboard navigation in tag autocomplete (↑↓ Enter Tab Escape) ([5ce5555](https://github.com/unishare-oss/unishare/commit/5ce5555ba54d7caa103af3154512233688b2826b))
- **search:** tag autocomplete dropdown in feed search bar using shadcn Popover + Input ([1055321](https://github.com/unishare-oss/unishare/commit/105532185161576830ba9867fb9e9b07bb3fccef))
- support video file uploads and inline preview ([0aaceb4](https://github.com/unishare-oss/unishare/commit/0aaceb443ae71f364c21e0e611da2bec55bd77d6))
- sync with origin/main ([9ca5e0c](https://github.com/unishare-oss/unishare/commit/9ca5e0ca2fb57552f1af3ababc252a9559ae3b9f))
- **tags:** display tags on post detail page ([3dbd0c4](https://github.com/unishare-oss/unishare/commit/3dbd0c466fcb92870cb25a00c0e407eef7f22d25))
- **tags:** make tags clickable — clicking filters feed by tag name ([60fd4de](https://github.com/unishare-oss/unishare/commit/60fd4de5bee8073438b8142c8bc7e2e38d0fab9f))
- **tags:** wire ?tag= to tagSlug filter on feed endpoint instead of FTS search ([ce7458b](https://github.com/unishare-oss/unishare/commit/ce7458b6960bd3ca1bd5e162945f278a77567986))
- **tags:** wire TagInput into post create/edit and render tags on feed cards ([cca62d1](https://github.com/unishare-oss/unishare/commit/cca62d15d28e94b750880a77c5f459e252b89a59))
- **types:** implement utility type ([f1f13a5](https://github.com/unishare-oss/unishare/commit/f1f13a5f8ff31de84e99cbcea24d8563a96ceb5a))
- update chat window and info pane UI ([e716366](https://github.com/unishare-oss/unishare/commit/e716366e349f5a39f79877eef0b29a5b45a740df))
- warn before leaving page during active background upload ([6d9a841](https://github.com/unishare-oss/unishare/commit/6d9a8418ce66bc55990c9d7cf0772a7d8c93a173))
- **web:** add dynamic OG metadata for canvas pages ([2749509](https://github.com/unishare-oss/unishare/commit/2749509627d51479192098a36d1d0f5a96dd739d))

### Performance Improvements

- **collab:** bump canvas + cursor sync to 60fps, server relay buffer to 8ms ([b22cee6](https://github.com/unishare-oss/unishare/commit/b22cee6f7249db3eeeb5e29bb50329d6789a2980))
- **collab:** reduce memory pressure on low-RAM servers ([232a383](https://github.com/unishare-oss/unishare/commit/232a383db18ecd0849ba80c749dcf176e87f6e74))
- **collab:** revert and rollback to 60fps ([3286a48](https://github.com/unishare-oss/unishare/commit/3286a488f6794a19d61a959131943cb12cb732dc))
- **trending:** use \_count instead of loading all reactions/comments into memory ([c3432d5](https://github.com/unishare-oss/unishare/commit/c3432d541d4f327e8283a4be6f49f65d2dfd728a))

### Reverts

- undo DM route consolidation ([2384cc0](https://github.com/unishare-oss/unishare/commit/2384cc0dc592fcbce8bd3c1337c69c53442c0f31))

# Changelog

All notable changes to this project will be documented in this file. See [semantic versioning](https://semver.org/) for commit conventions.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Font size control system with 7 levels (xsmall to xlarge)
- Global font scaling via CSS variables
- Improved post detail page spacing and typography

### Fixed

- Sidebar scrolling in navigation
- Font weight for better readability

---

## Older Releases

See [GitHub Releases](https://github.com/unishare-oss/unishare/releases) for the complete history.
