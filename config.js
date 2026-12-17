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
    {id: "a5",  title: "A5 · Label audit and human baseline", desc: "Answer the benchmark questions yourself, then check the reference answers. 200 items, about 2 days.", raters: ["R1", "R2"]}
  ]
};
