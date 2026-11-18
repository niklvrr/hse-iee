# Writing and Speaking section catalog

`writing-speaking.json` contains 30 distinct pairs of author-written practice sections. Each Writing section has a chart description task and an essay. Each Speaking section has three warm-up questions, one monologue prompt and four discussion questions. The chart figures are invented for this educational project and are labelled as such in the interface.

The structure follows the [HSE official demo](https://lang.hse.ru/ciele/demo) and its [2024 sample PDF](https://lang.hse.ru/mirror/pubs/share/890247944). HSE material is used as a **format reference only**; the prompts and chart data here are original project content (`original-2026` in `content/sources/catalog.json`). They are not official HSE or IELTS tasks, and the format of the 2026/27 Smart LMS exam has not been confirmed.

These 60 sections are available individually in the app. Answers and recordings are saved in the browser on the current device; they are not part of server attempts or exports. Eleven assembled practice exams use the first eleven Writing and Speaking pairs alongside the Reading and Listening sections below. This catalog does not constitute 30 completed full exams.

`reading/exam-{01..11}-reading-{1,2,3}.json` provide eleven complete Reading sections with thirty-three original passages and 330 evidence-backed questions. The factual references are linked in each passage; the passages and questions are newly authored. Each section is available individually, with local answer saving and feedback after submission. Another 19 Reading sections remain to be written.

`listening/exam-{01..11}-listening-{1,2,3}.json` provide eleven distinct Listening sections with 330 questions based on thirty-three VOA Learning English recordings. Each source article, transcript, MP3 URL, duration, SHA-256 and credit is recorded in the draft. The audio streams directly in the site from VOA; it requires internet and is not bundled or backed up here. Each section is available separately and within its corresponding full exam. Playback is one-time per part. The target is 15 distinct Listening sections, reused in full exam pairs 01/16 through 15/30; another four sections and twelve recordings remain. Reading, Writing and Speaking are distinct in all 30 full exams. These are original practice questions, not official HSE exams.

Run `npm run content:validate:drafts` to check shape, numbering and exact duplicate prompts. The strict `npm run content:validate` also checks this catalog and remains a release blocker until all full exams and audio are verified.
Run `npm run content:validate:reading` to check the Reading draft passages, question sequence, evidence and exact duplicates.
Run `npm run content:validate:listening` to check the Listening metadata, transcript evidence and question sequence. `npm run test:audio:live` opt-in checks playback from the remote MP3 host in Chromium.
