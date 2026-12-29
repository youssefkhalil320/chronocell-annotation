// Text shown to raters: study guides and the short card at the start of each block. Plain HTML strings.
window.GUIDES = {
tool: `
<h3>Using the tool</h3>
<ul>
<li><b>Your work saves itself</b> in this browser after every click. You can close the tab and come back on the same computer and browser at any time.</li>
<li><b>Images:</b> <kbd>←</kbd> <kbd>→</kbd> step through the images, <kbd>Space</kbd> plays them as a movie, <kbd>Z</kbd> zooms (drag the image to move around), <b>Compare two</b> puts two images side by side (zoom and position stay linked), <b>All images</b> shows them all at once.</li>
<li><b>Moving on:</b> <kbd>Enter</kbd> or the big button goes to the next item when the current one is complete. <b>Items</b> (top right) lists everything you have done; you can go back to change an answer until the reference labels of that block are shown.</li>
<li><b>Backup:</b> press <b>Download backup</b> now and then (and always at the end), and send the file to the study lead. <b>Load backup</b> restores it on another computer.</li>
</ul>`,

a2: `
<h2>Explanation check (A2)</h2>
<p>You will read short explanations that AI models wrote about microscopy images, and check them against the images. There are no right or wrong opinions: we want to know what the text claims and whether those claims are true. <b>Work alone</b>; do not discuss items with the other annotator until both of you have finished.</p>
<h3>Each item</h3>
<p>Left: the images the model saw, in the same order. Right: the question it was asked and its reasoning (its final answer was removed).</p>
<ul>
<li><b>T6 (arrow of time):</b> are these frames in forward or reverse order? The order may be true or reversed; that is the point of the task.</li>
<li><b>T3 (daughters):</b> which two numbered cells in Image 2 are the daughters of the numbered cell in Image 1?</li>
</ul>
<h3>Step 1 · Claims</h3>
<p>Click a sentence to select it (or drag over part of a sentence) for every <b>checkable</b> statement in the text, then press <b>+ Add claim</b> (or <kbd>A</kbd>). Checkable means you could look at the images and say whether it is true: "the cells get longer from Image 1 to Image 6", "cell 14 is directly below cell 10", "a cell divides into two", "the number of cells increases". Do <b>not</b> add general knowledge ("bacteria grow and divide"), method ("I compared the positions") or the conclusion itself. One claim per statement; a sentence with two statements gives two claims.</p>
<h3>Step 2 · True or false</h3>
<p>For each claim: <b>True</b> if the images show it, <b>False</b> if they show the opposite or something else, <b>Can't tell</b> if you cannot tell from these images. Judge only from what the images show <b>in the order given</b> (Image 1 → last image), even when the text says the order is reversed. The <b>Outlines</b> button (B. subtilis, PSC, HeLa) draws the reference cell outlines to help with counts and sizes.</p>
<h3>Step 3 · Conclusion and category</h3>
<p><b>T6:</b> under the reasoning you see the <b>model's final answer</b> (forward or reverse), which it gave separately after its reasoning. It is only the model's answer and is often wrong; the true order is never shown. Answer two questions about the <b>deciding claims</b> (growth, division, merging, cell count, death): are they true in the order shown, and does the model's final answer follow from them? If the deciding claims point to no direction at all, the answer does not follow. <b>T3:</b> click the daughter numbers the text gives (or type one that is not offered), then say whether the deciding claims (where the daughters are relative to the mother) are true. The tool fills in the T6 category:</p>
<table>
<tr><th>Category</th><th>When</th></tr>
<tr><td><b>Grounded</b></td><td>The deciding claims are true, and the final answer follows from them</td></tr>
<tr><td><b>Sees but doesn't use</b></td><td>The deciding claims are true, but the final answer goes the other way (or they point to no direction)</td></tr>
<tr><td><b>Story-following</b></td><td>The deciding claims are false, and the final answer follows from them (a plausible story the images do not show)</td></tr>
<tr><td><b>Incoherent</b></td><td>The deciding claims are false, and the final answer does not follow from them either</td></tr>
<tr><td><b>Silent</b></td><td>No checkable claim at all</td></tr>
</table>
<p>If the deciding claims are a mix you cannot call, pick the category yourself and say why in the notes. You can always change the suggested category; a change needs a short note.</p>
<p><b>T3 items are simpler:</b> list and mark the claims, note the numbers the text names, and say whether the deciding claims (where the daughters are relative to the mother) are true. There is no category to pick: it is worked out later from your answers and the model's final answer.</p>
<h3>Practice first</h3>
<p>Before the real items you will do <b>6 practice items</b> on real clips (not from the sample), with the same screen and the same steps. The explanations in the practice were written by us for training, so that each category appears once. After each one the tool shows how we would mark it, claim by claim, with the images still on screen. Practice answers are not scored.</p>
<p>About 300 items, roughly 2 working days. Take breaks; quality matters more than speed.</p>`,

a2c: `
<h2>Measurement check (A2c)</h2>
<p>A program measures simple things in short microscopy clips from reference cell outlines: how the number of cells changes, how individual cells grow, and whether the centre cell divides. You check whether those measurements are right. There are 50 short clips.</p>
<h3>How it works</h3>
<ol>
<li><b>First you answer blind.</b> For each clip there is one question, for example "does the number of cells go up, go down, or stay about the same?". Look at the clip <b>in the order shown</b> (first → last image) and answer. Use <b>Outlines</b> to see the reference cell outlines the program uses; you can also judge without them.</li>
<li><b>Then you see what the program said</b>, with its numbers, next to your answer, and say whether the program is right. If not, write why in a few words (for example "two cells at the top edge were not counted").</li>
</ol>
<p>"About the same" means a change too small to matter by eye. The program only counts a change when it is at least about 10% (smaller changes are "about the same"). If you really cannot tell, say so.</p>`,

a5: `
<h2>Label audit and human baseline (A5)</h2>
<p>You will answer the same questions that AI models were asked about microscopy images, and then check whether our reference answers are right. <b>Work alone</b>, and do not look anything up. Some questions are hard, and some may be impossible; that is part of what we measure, so a careful guess is fine.</p>
<h3>Two passes per block</h3>
<ol>
<li><b>Answer</b> every item of the block without seeing any reference answer. Pick your answer and how sure you are (sure / fairly sure / guess).</li>
<li><b>Check</b>: the tool then shows the reference answer next to yours for each item of that block. Your answers are locked at that point. Say whether the reference answer is correct as far as the images let you tell. Say <b>No</b> only when you can see that it is wrong, and write why in a few words.</li>
</ol>
<p>There are five blocks (20 to 60 items each, 200 in all), one per kind of question; each starts with a short explanation. About 2 working days. Take breaks.</p>
<h3>The images</h3>
<p>Numbers and yellow dots were drawn on the images by us; the numbers are assigned at random in every image, so the same cell usually has a different number in different images. Zoom in (<kbd>Z</kbd>) and use <b>Compare two</b> to look closely.</p>`,

blocks: {
 a2: {
  T6: `<h2>Block: arrow of time (T6)</h2><p>Each model was shown a short clip and asked whether the frames are in forward or reverse time order. The clip may really be reversed. Judge every claim by what happens <b>from Image 1 to the last image as shown</b>.</p>`,
  T3: `<h2>Block: find the daughters (T3)</h2><p>Each model was shown two images; a numbered cell in Image 1 divides before Image 2, and the model had to name its two daughters in Image 2. Numbers are drawn at random in each image. Deciding claims are about where cells are and how they relate to the mother. Here you only list and mark the claims, note the numbers named, and say whether the deciding claims are true; no category.</p>`
 },
 a2c: { all: `<h2>Measurements</h2><p>First answer all 50 clips blind; then you will see the program's measurement for each one.</p>` },
 a5: {
  T2: `<h2>Block: same cell, next image</h2><p>Two images of the same field, taken one shortly after the other. Every cell carries a random number in each image. <b>Which number in Image 2 is the same cell as the asked number in Image 1?</b> Click the number (or type it and press <kbd>Enter</kbd>). Tip: <b>Compare two</b> with zoom keeps both images aligned.</p>`,
  T3: `<h2>Block: find the daughters</h2><p>Two images; the asked cell in Image 1 divides between them. <b>Which two numbers in Image 2 are its daughters?</b> Click two numbers.</p>`,
  Pair: `<h2>Block: which image came first</h2><p>Two images from the same video, shown in random order. <b>Which one was taken first?</b> The intro says how far apart they are.</p>`,
  T7: `<h2>Block: cell fate</h2><p>Twelve images of the same field, 30 minutes apart, in time order. The colours are three fluorescent reporters in the nuclei. The cell of interest is in the centre (white ticks at the edges point to it). <b>Does it die, divide, or neither?</b> Play the clip (<kbd>Space</kbd>) or use <b>All images</b>.</p>`,
  T8: `<h2>Block: who divides next</h2><p>Eight images in time order. In the last image three cells are numbered; none of them divides within the images. <b>Which will be the first to divide after the last image?</b> Watch all three across the clip. In the check pass you will see the frames after the clip.</p>`
 }
},
check: {
 a2c: `<h2>Now: the program's measurements</h2><p>Your answers are locked. For each clip you will see the program's label and numbers next to your answer. Say whether the program is right; if not, write why.</p>`,
 a5: `<h2>Now: check the reference answers of this block</h2><p>Your answers for this block are now locked. For each item you will see the reference answer next to yours. Say whether the reference answer is correct as far as the images let you tell. Most will look right; say <b>No</b> only when you can see it is wrong, and write why. <b>Can't tell</b> is fine when the images do not settle it.</p>`
}
};
// A5b (25 Dec 2026): part 2 of A5 uses the same guide, block and check texts
window.GUIDES.a5b = window.GUIDES.a5; window.GUIDES.blocks.a5b = window.GUIDES.blocks.a5; window.GUIDES.check.a5b = window.GUIDES.check.a5;

// A6 (27 Dec 2026, PROTOCOL_A6.md). Deliberately says nothing about which cues are useful, so the guide does not prime them.
window.GUIDES.a6 = `
<h2>Why did you choose it? (A6)</h2>
<p>You will answer 60 short questions about microscopy images, and for each one write <b>why you chose your answer</b>: what in the images told you. There are no right or wrong reasons: we want to know what <b>you</b> looked at. <b>Work alone</b>, and do not look anything up.</p>
<h3>Each item, two steps</h3>
<ol>
<li><b>Answer</b> the question and say how sure you are.</li>
<li><b>Why?</b> Write a few sentences in your own words. Be concrete: which cells, which images, what changed. If nothing in particular decided it, say so.</li>
</ol>
<p>Two kinds of question:</p>
<ul>
<li><b>Arrow of time:</b> some frames from a video, shown either in their true order or reversed. Are they forward or reversed?</li>
<li><b>Find the daughters:</b> a numbered cell in Image 1 divides before Image 2. Which two numbers in Image 2 are its daughters? The numbers are given at random in each image.</li>
</ul>
<p>You will not see the right answers, except in the two practice items. About 60 seconds per item; the whole study takes about 1 to 1.5 hours, and you can stop and come back at any time.</p>`;
window.GUIDES.blocks.a6 = {
  T6: `<h2>Arrow of time</h2><p>Each item shows frames from a microscopy video, either in their true order or reversed (about half of each). Decide which, then write why.</p>`,
  T3: `<h2>Find the daughters</h2><p>A numbered cell in Image 1 divides before Image 2. Pick its two daughters in Image 2, then write why.</p>`
};

// A7 (29 Dec 2026, PROTOCOL_A7.md). No feedback and no truth anywhere, practice included.
window.GUIDES.a7 = `
<h2>Check the claims (A7)</h2>
<p>You will read 80 explanations that AI models wrote about short microscopy clips, and check the <b>claims</b> a program found in them. <b>Work alone</b>, and do not look anything up.</p>
<h3>Each item</h3>
<p>Left: the frames the model saw, in the same order. Right: its text. A claim is a statement about what happens in the images: the number of cells goes up, single cells get longer, a cell splits into two, a cell dies, nothing changes. Each claim is highlighted and numbered in the text, and restated in plain words below. For each claim:</p>
<ol>
<li><b>Does the text say this?</b> Yes, No, or <b>Says the opposite direction</b> (the text says the reverse change).</li>
<li><b>Is it true in these frames?</b> Judge the restated claim from the images. <b>Can't tell</b> is fine when the frames do not show it clearly.</li>
</ol>
<p>Then one question: does the text make another checkable claim about cell number, size, length, division, death or no change that is not listed?</p>
<p><b>Image order:</b> read every claim from <b>Image 1 to the last image, as shown</b>. Texts that call the last image the earliest ("from Image 6 back to Image 1 the cells grow") mean the reverse in image order (the cells shrink from Image 1 to Image 6). A cell that splits does not count as getting shorter.</p>
<p>Do <b>not</b> judge whether the model's final answer (forward or reversed) is right; it is not shown. Long texts: read around each highlighted claim and skim the rest.</p>
<p>Two practice items come first: answers are saved but not scored, and no right answers are shown, there or in the study. About 1.5 to 2 minutes per item, 2 to 2.5 hours in all; you can stop and come back at any time.</p>`;
window.GUIDES.blocks.a7 = {
  all: `<h2>Check the claims</h2><p>For every numbered claim: does the text say it, and is it true in the frames (read from Image 1 to the last image)? Then: is a checkable claim missing?</p>`
};
