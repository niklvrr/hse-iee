# Writing and Speaking section catalog

`writing-speaking.json` contains 30 distinct pairs of author-written practice sections. Each Writing section has a chart description task and an essay. Each Speaking section has three warm-up questions, one monologue prompt and four discussion questions. The chart figures are invented for this educational project and are labelled as such in the interface.

The structure follows the [HSE official demo](https://lang.hse.ru/ciele/demo) and its [2024 sample PDF](https://lang.hse.ru/mirror/pubs/share/890247944). HSE material is used as a **format reference only**; the prompts and chart data here are original project content (`original-2026` in `content/sources/catalog.json`). They are not official HSE or IELTS tasks, and the format of the 2026/27 Smart LMS exam has not been confirmed.

These 60 sections are available individually in the app. Answers and recordings from these new sections are currently saved in the browser on the current device and are not part of server attempts, exports or the exam score. The remaining Reading and Listening sections and the combined Exam Mode are still missing. Do not count this catalog as 30 completed full exams.

`reading/exam-01-reading-{1,2,3}.json` adds one complete Reading section with three original passages and 30 evidence-backed questions. The factual references are linked in each passage; the passages and questions are newly authored. The section is available individually in the app, with local answer saving and feedback after submission. Another 29 Reading sections remain to be written.

Run `npm run content:validate:drafts` to check shape, numbering and exact duplicate prompts. The strict `npm run content:validate` also checks this catalog and remains a release blocker until all full exams and audio are verified.
Run `npm run content:validate:reading` to check the Reading draft passages, question sequence, evidence and exact duplicates.
