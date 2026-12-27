![Talking Flashcards: timed captions into teacher-reviewed cards](assets/cover.jpg)

# Talking Flashcards · Teacher Studio

Turn a timed transcript into a revision deck. Teachers can inspect the start and end of every suggested clip, correct the wording and choose exactly what reaches students. The editor runs in a browser with no account, build step or model service.

![Reviewing four proposed topics and a set-aside reminder in the original sound-design example](examples/review.png)

## Try the sample

[Download the demo ZIP](https://github.com/sh1ranY/talking-flashcards-studio/archive/refs/heads/main.zip), extract it and open `index.html` directly in a modern browser. To serve the same files locally, run the following command from the repository root and open [localhost](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

1. Choose **Try the sample lecture**. The original [sound-design lesson](examples/sound.srt) has 34 caption cues spanning 6 minutes 32 seconds, including deliberate pauses. It works offline.
2. Open **Set aside**. The first 16 seconds contain an assignment reminder. The other four passages cover pitch, amplitude, timbre and clipping. Together they occupy 4 minutes 16 seconds.
3. Open **Topics**, edit a title, then approve the first clip. Hide another clip and approve the remaining topics. **Undo** restores the previous decision.
4. In **Student view**, inspect the three cards at phone width. Choose **Download HTML** for a standalone deck or **Print / PDF** for a paper handout. The hidden passage and reminder should be absent.

## From captions to cards

| Stage | How it works |
| --- | --- |
| Import | Accept SRT, WebVTT and timestamped text. The parser keeps absolute cue times and marks the estimated end of an untimed final line. |
| Suggest | English-language heuristics flag administrative passages. Gaps, transition phrases and changes in vocabulary suggest topic boundaries. Repeated terms guide draft titles and recall prompts. |
| Review | Inspect the timeline or follow captions in real time. Trim, split, restore or hide a passage. Editing a clip returns it to review. For long recordings, **10-minute set** proposes whole clips that fit a time budget. |
| Export | Only approved cards enter the student page. A text-only card includes its selected caption lines. A linked card opens a recording at the chosen time and includes a printable QR code. Optional reading notes and missing-word checks use caption extracts. |

The [slicer](js/slicer-engine.js) is independent of the [review state and export filter](js/lecture.js). The [handout renderer](js/student.js) creates a self-contained HTML file. The [player](js/player.js) and [QR encoder](js/qr.js) use the same recording ID and start time.

## Scope and privacy

- The example contains original text and no recording. The public edition omits private lecture materials, prepared videos, model endpoints and institution-specific settings.
- **Save draft** preserves the whole teaching set, including hidden captions. Keep that JSON private. Share only the reviewed student output. A trim inside a cue retains the entire overlapping caption line.
- Supplying a matching YouTube or hosted Panopto viewer link is optional. Supported Panopto hosts use the form `<tenant>.cloud.panopto.eu` or `<tenant>.cloud.panopto.com`. Use recordings and captions you have permission to process and share.
- Playback requires network access and any existing recording permissions. A timestamp is a navigation aid. A viewer with access can open the full recording. The browser does not download, transcribe or re-encode video.
- Suggested boundaries can split explanations or misclassify reminders. The recall exercise checks the speaker’s wording. It cannot assess conceptual understanding.

## Verification

Run the dependency-free checks with Node.js 22 or newer.

```sh
node --test tests/studio.test.cjs
```

The ten checks cover caption parsing, sample segmentation, draft restoration, approvals, trimming, output escaping, reading exercises and recording links. The sample workflow was also exercised locally in Chromium at 1440 px over HTTP and 390 px from a file, including draft round-trip, HTML download and QR rendering with a synthetic recording identifier. Live streaming, institutional sign-in, physical phone playback and printed QR scanning remain unverified.

Teacher Studio is an AI-assisted student project by Peixuan Yang. The public sample uses deterministic caption rules and runs locally.
