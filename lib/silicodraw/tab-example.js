/* SiliCoDraw's own code (MIT License). The example tab: the smallest complete part. It shows only with ?tabdev in the address.
   It registers, draws with text only (no markup from data), keeps a small file in the store, reads it back, lists it, moves it to the trash,
   and listens to the bus. Copy it to start a tab of your own: lib/silicodraw/tab-<your key>.js. */
(function () {
  'use strict';
  let api = null, off = null;
  const NOTE_PATH = 'lab/example/note.json';   // a final path of the designs' kind; api.store.where(NOTE_PATH) says where it lies tonight

  function draw(root) {
    const { el } = api.ui;
    const out = el('pre', { class: 'ex-out', 'aria-live': 'polite', text: 'Nothing read yet.' });
    const field = el('input', { type: 'text', value: 'Made-up note: plate 3 looked fine', 'aria-label': 'Note to keep', size: 40 });
    const show = v => { out.textContent = typeof v === 'string' ? v : JSON.stringify(v, null, 1); };
    const save = async () => {
      try {
        await api.store.write(NOTE_PATH, { note: field.value, at: new Date().toISOString() });   // an object is written as JSON
        const back = await api.store.read(NOTE_PATH, { as: 'json' });
        show({ wrote: NOTE_PATH, keptAt: api.store.where(NOTE_PATH), readBack: back });
        api.editor.ui.toast('Kept ' + NOTE_PATH);
      } catch (e) { show('Not kept: ' + e.message); }
    };
    const list = async () => { try { show(await api.store.list('lab/example/')); } catch (e) { show(e.message); } };
    const trash = async () => { try { show({ removed: await api.store.remove(NOTE_PATH), trash: await api.store.trash() }); } catch (e) { show(e.message); } };
    const dice = () => { const r = api.rng('example seed'); show({ algorithm: r.algorithm, first5: [1, 2, 3, 4, 5].map(() => r.int(6) + 1) }); };
    root.appendChild(el('div', { class: 'ex' }, [
      el('p', { text: 'This tab shows how a part works: it keeps a file, reads it back and lists it. Values here are made up.' }),
      el('div', { class: 'ex-row' }, [field, el('button', { type: 'button', text: 'Keep it', onclick: save }), el('button', { type: 'button', text: 'List', onclick: list }),
        el('button', { type: 'button', text: 'Move to trash', onclick: trash }), el('button', { type: 'button', text: 'Roll dice (seeded)', onclick: dice })]),
      el('div', { class: api.ui.playClass, style: { padding: '8px', margin: '10px 0' } }, [api.ui.playTag(), ' An amber box is a test copy: values there are for playing.']),
      out
    ]));
  }

  SiliCoDrawTabs.register({
    key: 'example',
    title: 'Example tab',
    escCloses: 'twice',                     // (the loader's option for tabs that draw: the first Esc the tab does not use only says so; checked by release/tests/tabs/cross/)
    notYet: 'This is only the example for builders; it does nothing useful.',
    mount(root, a) {
      api = a;
      api.ui.style('example', '.ex-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.ex-out{padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--field);white-space:pre-wrap;font-size:12px}');
      draw(root);
      off = api.bus.on('file:changed', m => { if (m.path.startsWith('lab/example/')) console.info('example tab: changed', m.path, m.kind); });
    },
    unmount() { if (off) off(); off = null; api = null; },
    // optional: the check page (release/tests/tabs-check.html) runs this after mount and reports what it returns
    async selfTest(a) {
      const R = [], ok = (name, pass, got) => R.push({ name, pass: !!pass, got });
      const w = await a.store.write('lab/example/self-test.json', { n: 42 });
      ok('write', w && w.path === 'lab/example/self-test.json', w);
      const back = await a.store.read('lab/example/self-test.json', { as: 'json' });
      ok('read back', back && back.n === 42, back);
      const L = await a.store.list('lab/example/');
      ok('list', L.some(x => x.path === 'lab/example/self-test.json'), L.map(x => x.path));
      const rm = await a.store.remove('lab/example/self-test.json');
      ok('to trash', rm && rm.id && (await a.store.read('lab/example/self-test.json')) === null, rm);
      ok('restore', (await a.store.restore(rm.id)) === 'lab/example/self-test.json' && (await a.store.read('lab/example/self-test.json', { as: 'json' })).n === 42);
      await a.store.write('lab/example/plain.txt', 'line one\nline two');
      ok('text file', (await a.store.read('lab/example/plain.txt')) === 'line one\nline two', a.store.where('lab/example/plain.txt'));
      let refused = '';
      try { await a.store.write('../x.json', '{}'); } catch (e) { refused = e.message; }
      ok('bad path refused', !!refused, refused);
      ok('editor names all found', a.editor.missing.length === 0, a.editor.missing);
      { // (a11y2) the loader's redraw in place keeps the keyboard near where it was: a control that turned itself off (↑ at the top) leaves it on the control
        // before it in its row; a control gone into a closed list leaves it on the row now in its place (never on the page itself)
        const host = document.createElement('div'); document.body.appendChild(host);
        const bt = (k, t, lbl) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.dataset.k = k; if (lbl) b.setAttribute('aria-label', lbl); return b; };
        const build = (rows, offTop, closed) => { host.textContent = ''; const ul = document.createElement('ul');
          rows.forEach((n, i) => { const li = document.createElement('li'); li.dataset.row = n; const up = bt('up-' + n, '↑', 'Up: ' + n); up.disabled = !!offTop && i === 0; li.append(bt('name-' + n, n), up); ul.appendChild(li); });
          host.appendChild(ul); if (closed) { const d = document.createElement('details'), sm = document.createElement('summary'); sm.textContent = 'Done'; d.append(sm, bt('name-' + closed, closed)); host.appendChild(d); } };
        try {
          build(['a', 'b', 'c']); host.querySelector('[data-k="up-b"]').focus(); a.ui.redraw(host, () => build(['b', 'a', 'c'], true)); const f1 = document.activeElement;
          host.querySelector('[data-k="name-a"]').focus(); a.ui.redraw(host, () => build(['b', 'c'], false, 'a')); const f2 = document.activeElement;
          ok('a redraw in place (a11y2): a control that turned itself off leaves the keyboard on the control before it in its row; one gone into a closed list, on the row now in its place',
            f1 && f1.dataset.k === 'name-b' && f2 && f2.dataset.k === 'name-c', { f1: f1 && (f1.dataset.k || f1.tagName), f2: f2 && (f2.dataset.k || f2.tagName) });
        } finally { host.remove(); }
      }
      return R;
    }
  });
})();
