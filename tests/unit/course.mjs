/* A small made-up course: three units, each with two readings (8 and 9 questions), two grammar points
   and a short text. Unit 2's short text is visible, the others are hidden. */
const mc = (qid) => ({ qid, kind: 'mc', prompt: 'Q ' + qid, options: ['right', 'wrong', 'also wrong'], correct: [0], explain: 'because' });
const gap = (qid) => ({ qid, kind: 'gap', prompt: 'Type [' + qid + ']' });
const quiz = (id, n, make = mc) => ({ id, type: 'quiz', questions: Array.from({ length: n }, (_, i) => make(id + '-' + (i + 1))) });
const reading = (id, n) => ({ id, type: 'reading', title: 'Story ' + id, blocks: [
  { id: id + '-text', type: 'tabpage', title: 'Reading', blocks: [{ id: id + '-p', type: 'text', text: 'Once.' }] },
  { id: id + '-qs', type: 'tabpage', title: 'Questions', blocks: [quiz(id + 'q', n)] }] });
const unit = (n, vocab) => ({ id: 'u' + n, title: `Unit ${n} — Topic`, section: 'units', blocks: [], children: [
  { id: `u${n}v`, title: '1. Vocabulary', blocks: [quiz(`u${n}voc`, vocab), quiz(`u${n}voc2`, vocab ? 2 : 0, gap)], children: [] },
  { id: `u${n}g`, title: '2. Grammar', blocks: [
    { type: 'heading', level: 1, text: 'One' }, quiz(`u${n}ga`, 12), { type: 'heading', level: 1, text: 'Two' }, quiz(`u${n}gb`, 12)], children: [] },
  { id: `u${n}r`, title: '3. Extra Reading', blocks: [reading(`u${n}r1`, 8), reading(`u${n}r2`, 9)], children: [
    { id: `u${n}st`, title: 'Short text: A small thing', hidden: n !== 2, blocks: [reading(`u${n}s`, 5)], children: [] }] }] });
export const makeTree = () => ({ pages: [{ id: 'pod', title: 'Podcasts', blocks: [], children: [] }, unit(1, 14), unit(2, 14), unit(3, 5)] });
