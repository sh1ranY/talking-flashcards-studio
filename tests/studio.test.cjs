const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

global.window = globalThis;
for (const module of ['sample', 'slicer-engine', 'qr', 'player', 'student', 'lecture']) {
  require('../js/' + module + '.js');
}

const L = window.TFLecture;
const S = window.TalkingFlashcardSlicer;
const demo = () => L.slice(window.sampleCaptions, 'Sound', L.source(''));
const source = 'https://example.cloud.panopto.eu/Panopto/Pages/Viewer.aspx?id='
  + ['0'.repeat(8),'0000','0000','0000','0'.repeat(12)].join('-');

test('embedded captions match the importable file exactly', () => {
  assert.equal(window.sampleCaptions, fs.readFileSync(path.join(__dirname, '../examples/sound.srt'), 'utf8'));
});

test('the sample keeps four topics and separates one reminder', () => {
  const set = demo();
  assert.equal(set.duration, 392);
  assert.deepEqual(set.items.map(c => [c.start, c.end, c.decision]), [
    [0,16,'cut'],[35,99,'pending'],[132,196,'pending'],[230,294,'pending'],[328,392,'pending']
  ]);
});

test('SRT, WebVTT and basic timestamps are accepted', () => {
  assert.equal(S.parseTranscript(window.sampleCaptions).length, 34);
  assert.equal(S.parseTranscript('WEBVTT\n\n00:10.200 --> 00:12.500\nSome words.')[0].start, 10.2);
  assert.equal(S.parseTranscript('00:02 First line\n00:06 Second line').at(-1).estimatedEnd, true);
});

test('empty input and an empty approval list cannot generate a deck', () => {
  assert.throws(() => L.slice('','',L.source('')), /timed captions/);
  assert.throws(() => L.student(demo(),true), /Approve a clip/);
});

test('exports exclude hidden, pending and set-aside content, including from notes', () => {
  const set = demo();
  set.items[1].decision = 'approved';
  set.items[2].decision = 'hidden';
  const doc = L.student(set, true);
  assert.match(doc, /tuning fork/);
  assert.match(doc, /Quick check/);
  assert.doesNotMatch(doc, /office hours|pressure variation|instruments playing|clipped sine/);
  assert.equal(doc.match(/<article /g).length, 1);
});

test('trimming excludes out-of-range cues from notes and transcripts', () => {
  const set = demo();
  const c = set.items[1];
  Object.assign(c, {decision:'approved',start:43,end:59});
  assert.equal(L.relative(c).length, 2);
  const doc = L.student(set, true);
  assert.match(doc, /tuning fork/);
  assert.doesNotMatch(doc, /by counting|five milliseconds/);
});

test('links discard unrelated query parameters and use the approved start', () => {
  const set = L.slice(window.sampleCaptions, 'Sound', L.source(source + '&extra=discardThis'));
  set.items[1].decision = 'approved';
  const doc = L.student(set, false);
  assert.match(doc, /example\.cloud\.panopto\.eu/);
  assert.match(doc, /start=35/);
  assert.match(doc, /class="qr"/);
  assert.doesNotMatch(doc, /discardThis|tuning fork/);
  assert.equal(L.url(L.source('https://youtu.be/abcdefghijk?x=discardThis'), 20.5),
    'https://www.youtube.com/watch?v=abcdefghijk&t=20s');
});

test('a draft preserves tenant and decisions, with no external lookups', () => {
  const set = L.slice(window.sampleCaptions,'Sound',L.source(source));
  const draft = {...set, format:'TalkingFlashcards/3'};
  draft.items[1].decision='approved';
  const restored=L.restore(JSON.stringify(draft));
  assert.equal(restored.items[1].decision, 'approved');
  assert.equal(L.url(restored.items[1]), source+'&start=35');
  draft.items[1].tenant='example.invalid';
  assert.throws(() => L.restore(JSON.stringify(draft)), /draft/);
});

test('a title with markup is rendered as plain text', () => {
  const set = demo();
  set.title = '<b>lesson</b>';
  set.items[1].decision = 'approved';
  assert.match(L.student(set, false), /&lt;b&gt;lesson&lt;\/b&gt;/);
});

test('each practice question has exactly one answer drawn from the clip', () => {
  for (const c of demo().items.slice(1)) {
    const q = L.board(c).checkpoint;
    const answers = q.options.filter(o => o.ok);
    assert.equal(answers.length, 1);
    assert.ok(c.cues.some(t => t[2].toLowerCase().includes(answers[0].t)));
  }
});
