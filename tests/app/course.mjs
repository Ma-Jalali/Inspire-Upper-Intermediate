/* A small made-up course in the same shape as the real one. Story and song titles match the drawn covers. */
const text = (id, t = 'Some words to read.') => ({ id, type: 'text', text: t });
const mc = (qid, n) => ({ qid, kind: 'mc', prompt: 'Question ' + n, options: ['Yes', 'No', 'Maybe'], correct: [0], explain: 'Because it is.' });
export const reading = (id, title) => ({ id, type: 'reading', title, audio: '', active: 0, blocks: [
  { id: id + 'a', type: 'tabpage', title: 'Reading', blocks: [text(id + 'p', title + '. This is the first line of the story. <b>Made small talk</b> with a <b>volunteer</b>.')] },
  { id: id + 'v', type: 'tabpage', title: 'Vocabulary', blocks: [text(id + 'w', '<b>make small talk</b>: have a light, polite conversation<br><b>a volunteer</b>: a person who works for no money<br><b>clock in / clock out</b>: record the time you start / finish work')] },
  { id: id + 'b', type: 'tabpage', title: 'Questions', blocks: [{ id: id + 'q', type: 'quiz', title: 'Questions', questions: [mc(id + '1', 1), mc(id + '2', 2)] }] }] });
export const page = (id, title, blocks = [text(id + 'x')], extra = {}) => ({ id, title, icon: 'book', blocks, children: [], ...extra });
export const unit = (n, name, stories, song) => ({ id: 'u' + n, title: `Unit ${n} — ${name}`, section: 'units', icon: 'book', colorFamily: 'g-plum', blocks: [], children: [
  page(`u${n}v`, '1. Vocabulary', [text(`u${n}v1`), { id: `u${n}vq`, type: 'quiz', title: 'Vocabulary quiz', questions: [mc(`u${n}vq1`, 1)] }]),
  page(`u${n}g`, '2. Grammar'),
  page(`u${n}r`, '3. Extra Reading', stories.map((t, i) => reading(`u${n}s${i + 1}`, t))),
  page(`u${n}s`, '4. Songs', song ? [{ id: `u${n}song`, type: 'audio', title: song, url: 'https://example.test/a.mp3' }] : [])] });
const toggle = (id, title) => ({ id, type: 'toggle', title, open: false, blocks: [{ id: id + 'a', type: 'audio', title: 'Listen', url: 'https://example.test/' + id + '.mp3' }] });
export const makeCourse = () => ({ rev: 1, title: 'Inspire Upper-Intermediate', byline: 'Mark', tagline: 'Learn a little every day.', pages: [
  { id: 'pod', title: 'Podcasts', section: 'general', icon: 'headphones', blocks: [], children: [
    page('pod6', '6 minute English', [toggle('e1', 'The smell of happiness'), toggle('e2', 'Can money buy happiness?'), toggle('e3', 'What to do in an earthquake')]),
    page('podesl', 'ESL Podcasts', [toggle('e4', '01 Introducing Yourself')])] },
  unit(7, 'Relationships', ['A Picture on the Fridge', 'The Ferry at Sunrise']),
  unit(8, 'Health, Fitness and Sport', ['Never Too Late to Start', 'The Rope Between Us']),
  unit(9, 'Food for Thought', ['Nothing Goes to Waste', 'A Taste of Home'], 'Hand in Hand')] });
