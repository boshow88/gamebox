/* Optional manual account personalization. No profile writes on load. */
(function () {
    'use strict';
    var COPY = {
        zh: {
            title: '個人化設定',
            nickname: '暱稱', nicknameNote: '顯示在選單和線上房間裡。留空就使用 Google 帳號名稱。', nicknameLabel: '暱稱',
            nicknameSaved: '暱稱已儲存。', nicknameCleared: '已改回 Google 帳號名稱。',
            face: '頭像底色', faceNote: '頭像是暱稱或名字的第一個字。', faceSaved: '底色已儲存。',
            faces: { blue: '藍色', green: '綠色', orange: '橘色', red: '紅色', pink: '粉紅色', purple: '紫色', teal: '藍綠色', grey: '灰色' },
            birthday: '生日', note: '選填，用於生日當天的個人化內容，可隨時刪除。',
            month: '月', day: '日', save: '儲存', remove: '刪除', confirm: '確認刪除',
            empty: '未設定', monthDay: function (m, d) { return m + ' 月 ' + d + ' 日'; },
            loading: '正在讀取設定…', retry: '重新讀取', busy: '正在處理…', saved: '生日已儲存。', removed: '生日資料已刪除。',
            signin: '以 Google 帳號登入', signinNote: '請先登入，再設定帳號的個人化資料。', offline: '目前無法連線，請稍後再試。',
            closed: '已取消登入。', blocked: '登入視窗未能開啟。請允許此網站開啟彈出式視窗後再試。',
            error: '設定未能儲存，請稍後再試。', invalid: '請選擇有效的月、日。',
        },
        en: {
            title: 'Personalization',
            nickname: 'Nickname', nicknameNote: 'Shown in the menu and in online rooms. Leave it empty to use your Google name.', nicknameLabel: 'Nickname',
            nicknameSaved: 'Nickname saved.', nicknameCleared: 'Back to your Google name.',
            face: 'Picture colour', faceNote: 'Your picture is the first character of your nickname or name.', faceSaved: 'Colour saved.',
            faces: { blue: 'Blue', green: 'Green', orange: 'Orange', red: 'Red', pink: 'Pink', purple: 'Purple', teal: 'Teal', grey: 'Grey' },
            birthday: 'Birthday', note: 'Optional, for birthday-specific content on the day. You can delete it at any time.',
            month: 'Month', day: 'Day', save: 'Save', remove: 'Delete', confirm: 'Confirm deletion',
            empty: 'Not set', monthDay: function (m, d) { return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] + ' ' + d; },
            loading: 'Loading settings…', retry: 'Reload', busy: 'Processing…', saved: 'Birthday saved.', removed: 'Birthday details deleted.',
            signin: 'Sign in with Google', signinNote: 'Sign in to manage your account personalization.', offline: 'Connection is unavailable. Please try again later.',
            closed: 'Sign-in cancelled.', blocked: 'The sign-in window could not open. Allow pop-ups for this site and try again.',
            error: 'Settings could not be saved. Please try again later.', invalid: 'Select a valid month and day.',
        },
    };
    function node(tag, className, text) {
        var element = document.createElement(tag); if (className) element.className = className;
        if (text != null) element.textContent = text; return element;
    }
    // The colours are in css/launcher.css. The first stands for none chosen.
    var FACES = ['blue', 'green', 'orange', 'red', 'pink', 'purple', 'teal', 'grey'];
    function face(profile) { var id = profile && profile.face; return FACES.indexOf(id) > 0 ? id : null; }
    function create(options) {
        var user, profile = null, draft = null, nickDraft = null, dirty = false, busy = false, message = '', dialog = null, serial = 0, armed = false, armTimer = null, picked = null;
        function copy() { return COPY[options.getLocale() === 'zh' ? 'zh' : 'en']; }
        function network() { return window.ArcadeAuth || window.ArcadeNet; }
        function signed() { return user && !user.anon; }
        function errorKey(error) {
            var code = error && error.code || '';
            if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'closed';
            if (code === 'auth/popup-blocked') return 'blocked';
            return 'error';
        }
        function run(operation, success, done) {
            if (busy || !signed() || !profile || !window.CloudSync || !window.CloudSync.saveProfileFields) return;
            var token = ++serial, opened = dialog, uid = user.uid;
            function current() { return token === serial && dialog === opened && opened.ov.isConnected && signed() && user.uid === uid; }
            busy = true; message = ''; armed = false; render();
            var result;
            try { result = operation(uid); } catch (error) { result = Promise.reject(error); }
            Promise.resolve(result).then(function (saved) {
                if (!current() || saved === false) return;
                if (!picked) { dirty = false; draft = null; }   // a colour leaves an unsaved birthday alone
                message = success; if (done) done();
            }).catch(function (error) { if (current()) message = errorKey(error); }).finally(function () {
                if (!current()) return;
                var chosen = picked; busy = false; picked = null; render();
                if (chosen) { var on = dialog.body.querySelector('.personalization-face input:checked'); if (on) on.focus({ preventScroll: true }); }
            });
        }
        function render() {
            if (!dialog || !dialog.ov.isConnected) return;
            var text = copy(), N = network();
            dialog.ov.querySelector('.modal-title').textContent = text.title;
            var body = dialog.body; body.replaceChildren(); body.classList.add('personalization-settings'); body.setAttribute('aria-busy', String(busy));
            function status() { var line = node('p', 'personalization-status', busy ? text.busy : text[message] || ''); line.setAttribute('role', 'status'); return line; }
            // Not ready for settings yet: one note (and action) for the whole dialog.
            var gate = node('section', 'personalization-section');
            if (!N || (user === undefined && N.ok)) gate.append(node('p', 'personalization-note', text.loading));
            else if (!N.ok) gate.append(node('p', 'personalization-note', text.offline));
            else if (!signed()) {
                gate.append(node('p', 'personalization-note', text.signinNote));
                var signin = node('button', 'personalization-button primary', text.signin); signin.type = 'button';
                signin.addEventListener('click', function () {
                    signin.disabled = true;
                    Promise.resolve(N.signInGoogle()).catch(function (error) { message = errorKey(error); render(); }).finally(function () { signin.disabled = false; });
                }); gate.append(signin);
            } else if (!profile) {
                gate.append(node('p', 'personalization-note', text.loading));
                var retry = node('button', 'personalization-button', text.retry); retry.type = 'button';
                retry.disabled = !window.ArcadeNet || !window.ArcadeNet.ok;
                retry.addEventListener('click', function () {
                    retry.disabled = true;
                    Promise.resolve(window.CloudSync.sync()).then(function (ok) { if (!ok) { message = 'error'; render(); } }).finally(function () { retry.disabled = false; });
                }); gate.append(retry);
            } else gate = null;
            if (gate) { gate.append(status()); body.append(gate); return; }

            // Each setting: a title row (with the current value), one row of controls, a short note.
            function setting(id, title, current) {
                var section = node('section', 'personalization-section'); section.id = id;
                var head = node('div', 'personalization-head');
                var heading = node('h2', '', title); heading.id = id + '-title'; head.append(heading);
                if (current != null) head.append(node('span', 'personalization-current', current));
                section.append(head); section.setAttribute('aria-labelledby', heading.id);
                return section;
            }

            // Nickname (empty = the Google name).
            var nicknameMax = N.nicknameMax || 20, clean = N.cleanNickname || function (value) { return String(value || '').trim() || null; };
            var saved = clean(profile.nickname);
            if (nickDraft === null) nickDraft = saved || '';
            var nick = setting('personalization-nickname', text.nickname, null);
            var nickForm = node('form', 'personalization-inline'); nickForm.id = 'nickname-form';
            var nickInput = node('input', 'personalization-input'); nickInput.id = 'nickname-input'; nickInput.type = 'text';
            nickInput.maxLength = nicknameMax; nickInput.autocomplete = 'nickname'; nickInput.spellcheck = false;
            nickInput.placeholder = (user && user.googleName) || ''; nickInput.value = nickDraft; nickInput.disabled = busy;
            nickInput.setAttribute('aria-label', text.nicknameLabel);
            nickInput.addEventListener('input', function () { nickDraft = nickInput.value; });
            var nickSave = node('button', 'personalization-button primary', text.save); nickSave.type = 'submit'; nickSave.id = 'nickname-save'; nickSave.disabled = busy;
            nickForm.append(nickInput, nickSave);
            nickForm.addEventListener('submit', function (event) {
                event.preventDefault();
                var value = clean(nickDraft);
                if (value === saved) { nickDraft = value || ''; message = value ? 'nicknameSaved' : 'nicknameCleared'; render(); return; }
                run(function (uid) { return window.CloudSync.saveProfileFields({ nickname: value }, uid); }, value ? 'nicknameSaved' : 'nicknameCleared', function () { nickDraft = null; });
            });
            nick.append(nickForm, node('p', 'personalization-note', text.nicknameNote));

            // The colour behind the initial, saved as it is chosen.
            var colour = setting('personalization-face', text.face, null), faces = node('div', 'personalization-faces');
            faces.setAttribute('role', 'radiogroup'); faces.setAttribute('aria-labelledby', 'personalization-face-title');
            FACES.forEach(function (id) {
                var label = node('label', 'personalization-face'), input = node('input'), name = user.name || user.email || '?';
                label.dataset.face = id; label.title = text.faces[id];
                input.type = 'radio'; input.name = 'face'; input.value = id; input.disabled = busy; input.setAttribute('aria-label', text.faces[id]);
                input.checked = id === (picked || face(profile) || FACES[0]);
                input.addEventListener('change', function () {
                    picked = id;
                    run(function (uid) { return window.CloudSync.saveProfileFields({ face: id === FACES[0] ? null : id }, uid); }, 'faceSaved');
                });
                label.append(input, node('span', '', Array.from(name.trim())[0].toUpperCase())); label.lastChild.setAttribute('aria-hidden', 'true');
                faces.append(label);
            });
            colour.append(faces, node('p', 'personalization-note', text.faceNote));

            // Birthday: month and day only.
            var birthday = window.GameBoxBirthday.normalizeBirthday(profile.birthday);
            if (!draft) draft = { month: birthday ? birthday.month : 0, day: birthday ? birthday.day : 0 };
            var bday = setting('personalization-birthday', text.birthday, birthday ? text.monthDay(birthday.month, birthday.day) : text.empty);
            if (profile.birthday != null) {
                var remove = node('button', 'personalization-link danger' + (armed ? ' armed' : ''), armed ? text.confirm : text.remove); remove.id = 'birthday-remove'; remove.type = 'button'; remove.disabled = busy;
                remove.addEventListener('click', function () {
                    if (!armed) { armed = true; clearTimeout(armTimer); armTimer = setTimeout(function () { armed = false; render(); }, 5000); render(); return; }
                    clearTimeout(armTimer);
                    run(function (uid) { return window.CloudSync.saveProfileFields({ birthday: null }, uid); }, 'removed');
                }); bday.querySelector('.personalization-head').append(remove);
            }
            var form = node('form', 'personalization-inline personalization-date'); form.id = 'birthday-manual-form';
            function fillOptions(input, max) {
                var placeholder = node('option', '', text[input.dataset.field]); placeholder.value = '';
                var list = [placeholder];
                for (var i = 1; i <= max; i++) { var option = node('option', '', String(i)); option.value = String(i); list.push(option); }
                input.replaceChildren.apply(input, list);
                input.value = draft[input.dataset.field] ? String(draft[input.dataset.field]) : '';
            }
            function daysIn(month) { return month ? new Date(2000, month, 0).getDate() : 31; }
            function select(field, max) {
                var label = node('label'); label.htmlFor = 'birthday-' + field;
                label.append(node('span', 'visually-hidden', text[field]));
                var input = node('select', 'gb-select'); input.id = label.htmlFor; input.required = true; input.dataset.field = field; input.disabled = busy;
                fillOptions(input, max);
                input.addEventListener('change', function () {
                    draft[field] = Number(input.value); dirty = true;
                    if (field === 'month') {
                        // Update the day list in place: no re-render, so focus and scroll stay put.
                        var limit = daysIn(draft.month);
                        if (draft.day > limit) draft.day = limit;
                        fillOptions(form.querySelector('#birthday-day'), limit);
                    }
                }); label.append(input); form.append(label);
            }
            select('month', 12); select('day', daysIn(draft.month));
            var save = node('button', 'personalization-button primary', text.save); save.type = 'submit'; save.id = 'birthday-save'; save.disabled = busy; form.append(save);
            form.addEventListener('submit', function (event) {
                event.preventDefault();
                var date = window.GameBoxBirthday.normalizeBirthday({ month: draft.month, day: draft.day });
                if (!date) { message = 'invalid'; render(); return; }
                var patch = { birthday: date };
                run(function (uid) { return window.CloudSync.saveProfileFields(patch, uid); }, 'saved');
            });
            bday.append(form, node('p', 'personalization-note', text.note));
            body.append(nick, colour, bday, status());
        }
        return {
            show: function () {
                serial++; busy = false; picked = null; message = ''; armed = false; nickDraft = null; clearTimeout(armTimer);
                if (dialog && dialog.ov.isConnected) dialog.close();
                dialog = options.openModal(copy().title, { form: true }); render();
            },
            setUser: function (next) {
                if (!next || !user || next.uid !== user.uid || next.anon) { serial++; profile = null; draft = null; nickDraft = null; dirty = false; busy = false; picked = null; message = ''; armed = false; clearTimeout(armTimer); }
                user = next; render();
            },
            update: function (data, uid) { if (!signed() || user.uid !== uid) return; profile = data || {}; if (!dirty && !busy) draft = null; render(); },
            refreshLocale: render,
        };
    }
    window.GameBoxBirthdaySettings = { create: create, face: face };
})();
