/* What the sections of the admin panel (docs/analytics/preview.html) are built with. */
(function () {
    'use strict';
    function node(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text != null) el.textContent = text;
        return el;
    }
    // look: '' for the quiet one, 'primary', or 'danger' for what cannot be undone.
    function button(label, run, look) {
        const el = node('button', 'admin-button' + (look ? ' is-' + look : ''), label);
        el.type = 'button';
        el.addEventListener('click', run);
        return el;
    }
    const PICTURES = { check: '<path d="M20 6 9 17l-5-5"/>', bin: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>', back: '<path d="m15 18-6-6 6-6"/>' };
    function icon(name) {
        const el = node('span', 'admin-icon');
        el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${PICTURES[name]}</svg>`;
        return el;
    }
    // One of a few, side by side. paint(chosen, labels) says which is on; a label is a text or nodes.
    function choices(names, pick) {
        const el = node('div', 'admin-choices'), buttons = names.map(name => button('', () => pick(name)));
        buttons.forEach(one => { one.className = ''; });
        el.append(...buttons);
        return { el, paint(chosen, labels) {
            buttons.forEach((one, i) => { one.replaceChildren(...[labels[names[i]]].flat()); one.setAttribute('aria-pressed', String(names[i] === chosen)); });
        } };
    }
    /* The panel's one question before something is changed or lost. Resolves to true only for the
       `yes` button; Esc, the `no` button and a tap beside the card leave things as they are. */
    function confirm({ title, text, yes, no, look = 'primary' }) {
        return new Promise(resolve => {
            const dialog = node('dialog', 'admin-ask'), heading = node('h3', '', title), actions = node('div', 'admin-ask-actions');
            // The answer counts from the press; the card fades after it.
            const answer = sure => { resolve(sure); if (dialog.open) dialog.close(); };
            const keep = button(no, () => answer(false)), go = button(yes, () => answer(true), look);
            heading.id = 'admin-ask-title';
            dialog.setAttribute('aria-labelledby', heading.id);
            actions.append(keep, go);
            dialog.append(heading, node('p', '', text), actions);
            dialog.addEventListener('click', event => { if (event.target === dialog) answer(false); });
            dialog.addEventListener('close', () => {
                answer(false);        // Esc; nothing new after a press
                heading.id = '';      // the next question may open while this one still fades
                Promise.allSettled(dialog.getAnimations().map(a => a.finished)).then(() => dialog.remove());
            });
            document.body.append(dialog);
            dialog.showModal();
            keep.focus();
        });
    }
    /* A list that arrives in pages. What is there stays, dimmed only when the answer is slow, until
       the new page is in; an answer that is no longer wanted is dropped.
       read(cursor) -> { items, cursor, more }; draw(items) fills `list`; words: { loading, more }. */
    function pager({ read, draw, words, explain }) {
        const list = node('div', 'admin-list'), status = node('p', 'admin-status');
        const more = button('', () => load(true));
        let turn = 0, cursor = null, busy = false;
        const self = { items: [], list, status, more, loaded: false, say, load, paint };
        status.setAttribute('role', 'status');
        more.classList.add('admin-more'); more.hidden = true;
        function say(text, quiet) { status.textContent = text; status.classList.toggle('is-quiet', !!quiet); }
        function paint() { more.textContent = words().more; if (self.loaded) draw(self.items); }
        async function load(append = false) {
            const mine = ++turn;
            busy = more.disabled = true;
            say(words().loading, self.loaded);
            list.classList.toggle('is-loading', !append); list.setAttribute('aria-busy', 'true');
            let page = null, error = null;
            try { page = await read(append ? cursor : null); } catch (caught) { error = caught; }
            if (mine !== turn) return;
            busy = more.disabled = false;
            list.classList.remove('is-loading'); list.removeAttribute('aria-busy');
            if (error) { say(explain(error)); return; }
            self.items = append ? self.items.concat(page.items) : page.items;
            cursor = page.cursor; more.hidden = !page.more; self.loaded = true;
            say(''); paint();
        }
        Object.defineProperty(self, 'busy', { get: () => busy });
        return self;
    }
    window.GameBoxAdmin = { node, button, icon, choices, confirm, pager };
})();
