// Site settings. Edit this file only.
window.CC_CONFIG = {
  // Optional: a Google Apps Script web-app URL (see apps_script.gs) that receives every saved item automatically.
  // Leave "" to keep answers only in the browser + the "Download backup" file.
  SUBMIT_URL: "https://script.google.com/macros/s/AKfycbzu8oQzPeBMYBN-BsLO6AciMn1a90_qavR-BrLu0-Oz3PioB0narU_S9nriU2XkCrOn/exec",
  // Where raters send their backup file (shown on the finish screen).
  CONTACT: "the study lead",
  studies: [
    {id: "a2",  title: "A2 · Explanation check", desc: "Read AI explanations of microscopy clips; list their claims, mark each true or false, pick a category. 300 items, about 2 days.", raters: ["R1", "R2"]},
    {id: "a2c", title: "A2c · Measurement check", desc: "Check a program's measurements (cell counts, sizes, divisions) on 50 short clips. About 2 hours.", raters: ["R1"]},
    {id: "a5",  title: "A5 · Label audit and human baseline", desc: "Answer the benchmark questions yourself, then check the reference answers. 200 items, about 2 days.", raters: ["R1", "R2"]},
    {id: "a5b", title: "A5b · Label audit and human baseline, part 2", desc: "The same questions as A5 on 160 new items. About 1.5 days.", raters: ["R1", "R2"]},
    {id: "a6",  title: "A6 · What told you?", desc: "Answer 60 questions about microscopy clips, and say what in the images told you. About 1 to 1.5 hours.", raters: ["R1", "R2"]},
    {id: "a7",  title: "A7 · Check the claims", desc: "Read 80 AI explanations of microscopy clips; for each highlighted claim, say whether the text says it and whether it is true in the images. About 2 to 2.5 hours.", raters: ["R1", "R2"]}
  ]
};
