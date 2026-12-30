/**
 * GameBox — unified launcher.
 *
 * Framework-free, no build step (matches the two game collections it hosts).
 * Everything is data-driven: each game is one entry in GAMES with a `tags`
 * array, and the launcher renders cards + a tag filter bar from that list.
 * The arcade / puzzle split is NOT a user-facing category — it only decides
 * which sub-folder a game lives in (and, inside the game, which theme it uses).
 *
 * Adding a game = append one entry to GAMES (+ its strings). Nothing else here
 * needs editing, so two people can add different games with minimal conflict.
 */
(function () {
    'use strict';

    // ---------------------------------------------------------------
    // Kinds, in the order of the buttons. A game's first tag is its main kind, the one it is
    // listed under; a second kind only adds it to that button (two at most). `multi` says with
    // whom, not what, and comes on top. The colour is that of the game's drawing and card.
    // ---------------------------------------------------------------
    var TAGS = [
        { id: 'logic',  color: '#6ea8fe' },
        { id: 'action', color: '#ff7a59' },
        { id: 'casual', color: '#4cc9a8' },
        { id: 'multi',  color: '#b58cff' },
    ];

    // ---------------------------------------------------------------
    // Games. `href` is relative to this launcher. `theme` is informational
    // only (which collection / palette the game itself uses).
    // ---------------------------------------------------------------
    var GAMES = [
        { id: 'tangle', theme: 'arcade', icon: 'tangle', color: '#65bcaf', href: './games/tangle.html', tags: ['casual'] },
        {
            id: 'trash-toss', theme: 'arcade', icon: 'trash-2', color: '#92969e', wip: true,
            href: './games/trash-toss.html',
            tags: ['action', 'multi'],
        },
        {
            id: 'night-market', theme: 'arcade', icon: 'cat', color: '#ff8a3d', wip: true,
            href: './games/night-market.html',
            tags: ['action'],
        },
        {
            id: 'sleigh', theme: 'arcade', icon: 'gift', color: '#ef5b5b',
            href: './games/sleigh.html',
            tags: ['action'],
        },
        {
            id: 'rune-stones', theme: 'arcade', icon: 'stone', color: '#86cfc6',
            href: './games/rune-stones.html',
            tags: ['casual', 'multi'],
        },
        {
            id: 'colour-ladder', theme: 'arcade', icon: 'ladder', color: '#f472b6',
            href: './games/colour-ladder.html',
            tags: ['action'],
        },
        {
            id: 'bullet-storm', theme: 'arcade', icon: 'target', color: '#a78bfa',
            href: './games/bullet-storm.html',
            tags: ['action'],
        },
        {
            id: 'beam', theme: 'arcade', icon: 'zap', color: '#22d3ee',
            href: './games/beam.html',
            tags: ['casual', 'multi'],
        },
        {
            id: 'prime-zuma', theme: 'arcade', icon: 'coins', color: '#f97316',
            href: './games/prime-zuma.html',
            tags: ['action'],
        },
        {
            id: 'darts', theme: 'arcade', icon: 'darts', color: '#22c55e',
            href: './games/darts.html',
            tags: ['action', 'multi'],
        },
        {
            // Keep the existing feedback/record identity across the Impressions rename.
            id: 'memory', theme: 'arcade', icon: 'blend', color: '#d7b98e',
            href: './games/impressions.html',
            tags: ['casual', 'multi'], wip: true,
        },
        {
            id: 'patches', theme: 'puzzle', icon: 'layout-template-ccw', color: '#e5484d',
            href: './games/patches.html',
            tags: ['logic'],
        },
        {
            id: 'hashi', theme: 'puzzle', icon: 'graph-star', color: '#8a5a2c',
            href: './games/hashi.html',
            tags: ['logic'],
        },
        {
            id: 'tango', theme: 'puzzle', icon: 'sun-moon-balance', color: '#f5a623',
            href: './games/tango.html',
            tags: ['logic'],
        },
        {
            id: 'sudoku', theme: 'puzzle', icon: 'grid-3x3', color: '#2e7d32',
            href: './games/sudoku.html',
            tags: ['logic'],
        },
        {
            id: 'zip', theme: 'puzzle', icon: 'route', color: '#3b82f6',
            href: './games/zip.html',
            tags: ['logic'],
        },
        {
            id: 'guards', theme: 'puzzle', icon: 'user', color: '#4f46e5',
            href: './games/guards.html',
            tags: ['logic'],
        },
        {
            id: 'nonogram', theme: 'puzzle', icon: 'image', color: '#7c3aed',
            href: './games/nonogram.html',
            tags: ['logic'],
        },
        {
            id: 'queens', theme: 'puzzle', icon: 'crown', color: '#b341d1',
            href: './games/queens.html',
            tags: ['logic'],
        },
        {
            id: 'unshackle', theme: 'puzzle', icon: 'unlink', color: '#b5684e',
            href: './games/unshackle.html',
            tags: ['casual'],
        },
        {
            id: 'fuse', theme: 'puzzle', icon: 'combine', color: '#0d9488',
            href: './games/sumbreak.html',
            tags: ['logic'],
        },
    ];

    GAMES.sort(byDefaultOrder);

    // ---------------------------------------------------------------
    // i18n
    // ---------------------------------------------------------------
    var STRINGS = {
        en: {
            subtitle: 'A collection of small games.',
            allGames: 'All games',
            filterGames: 'Filter games by tag',
            gameSort: 'Sort by',
            sort_default: 'Default order',
            sort_popular: 'Popular',
            sort_recent: 'Recently played',
            sort_released: 'Release date',
            sort_updated: 'Update date',
            sort_name: 'Name',
            listedOn: 'Listed',
            playedOn: 'Played',
            updatedOn: 'Updated',
            signIn: 'Sign in',
            signingIn: 'Signing in…',
            signInCancelled: 'Sign-in was cancelled. You can try again.',
            signInBlocked: 'The sign-in window was blocked. Allow pop-ups for this site, then try again.',
            signInError: 'Sign-in could not finish. Please try again.',
            signInWaiting: 'Sign-in has not finished. You can try again or reload this page.',
            reloadAccount: 'Reload page',
            accountLoading: 'Restoring your account…',
            accountError: 'Account verification is unavailable. Please reload to retry.',
            accessChecking: 'Checking access…',
            accessError: 'Unable to verify access. Please try again.',
            retryAccess: 'Try again',
            signOut: 'Sign out',
            account: 'Account',
            personalization: 'Personalization',
            claimTitle: 'Add these games\u2019 scores to your account?',
            claimNote1: 'These are games your account doesn\u2019t have yet but this device has records for.',
            claimNote2: 'They\u2019ll be bound to this account and synced to your devices (hidden once you sign out). Each game is claimed only once; games you\u2019ve already played are left untouched.',
            claimYes: 'Add them',
            claimNo: 'No thanks',
            section_wip: 'In progress',
            isNew: 'New',
            keepPlaying: 'Continue',
            random: 'Random pick',
            another: 'Another one',
            play: 'Play',
            backToAll: 'Back to all games',
            seeAll: 'See all {n}',
            gameCount: '{n} games',
            gameCountOne: '1 game',
            kind_logic: 'Take your time and think',
            kind_action: 'Quick eyes and steady hands',
            kind_casual: 'For when you want to relax',
            kind_multi: 'Open a room and play with friends',
            wipGateMsg: 'This one is still being built \u2014 it isn\u2019t open yet.',
            wipGateStay: 'I\u2019ll wait',
            wipGateGo: 'Let me in anyway',
            feedbackLink: 'Feedback',
            feedbackTitle: 'Feedback box',
            feedbackHint: 'Report an issue, suggestion, or idea.',
            feedbackAccountHint: 'Your feedback and admin replies will appear in My feedback.',
            feedbackGuestHint: 'Sign in with Google before sending to keep track of feedback and receive replies.',
            feedbackPlaceholder: 'Type your feedback…',
            feedbackSend: 'Send',
            feedbackCancel: 'Cancel',
            feedbackThanks: 'Thanks — got it!',
            feedbackError: 'Couldn\u2019t send — please try again later.',
            feedbackKindLabel: 'Type',
            feedbackGameLabel: 'Game',
            feedbackKindIdea: 'Idea',
            feedbackKindBug: 'Bug',
            feedbackKindOther: 'Other',
            feedbackGameAny: 'Not specified',
            menu: 'Menu',
            myRecords: 'Records & achievements',
            share: 'Share with friends',
            shareText: 'Come and play GameBox with me!',
            shareCopied: 'Message and link copied. Paste it to a friend',
            recordsEmpty: 'No records yet — play a few rounds!',
            recPieces: '{n} pieces',
            recSandbag: 'Sandbag', recVersus: 'Versus CPU', recFastestWin: 'Fewest rounds',
            recordScore: 'High score', recSurvived: 'Time survived',
            recordsTab: 'Records', recordsOther: 'Action and more',
            achievementsTab: 'Achievements',
            recordPlace: 'Best place',
            recTotal: 'Best total',
            recSpin: 'Best spin',
            recWins: 'W/G',
            diffEasy: 'Easy',
            diffNormal: 'Normal', diffMedium: 'Medium',
            diffHard: 'Hard',
            diffInsane: 'Insane',
            anonLabel: 'Guest',
            del: 'Delete',
            confirmDelete: 'Confirm?',
            analyticsTitle: 'Admin',
            adminSection: 'Administration',
            devMode: 'Developer mode',
            devModeBadge: 'Developer mode · plays not counted',
            soundOn: 'Sound on',
            soundOff: 'Muted',
            close: 'Close',

            tag_puzzle: 'Puzzle',
            tag_logic: 'Puzzles',
            tag_action: 'Action',
            tag_casual: 'Casual',
            tag_multi: 'Multiplayer',

            'rune-stones_name': 'Rune Stones',
            'rune-stones_tagline': 'Match runes to score, or duel to win.',
            'rune-stones_body': 'Drag a stone to line up three or more of a colour. The colours you clear are your attack.',
            'colour-ladder_name': 'Colour Ladder',
            'colour-ladder_tagline': 'Right ball, right basket. Keep up.',
            'colour-ladder_body': 'Coloured balls fall down the lines. Move the rungs to bring each into its own basket.',
            'bullet-storm_name': 'Bullet Storm',
            'bullet-storm_tagline': 'Dodge the bullets, outlast the storm.',
            'bullet-storm_body': 'Bullets fly in from every side. Slip through the gaps and see how long you last.',
            'trash-toss_name': 'Trash Toss',
            'trash-toss_tagline': 'Find your angle. Make the toss.',
            'trash-toss_body': 'Set the angle, hold for power and let go. The narrower the bin, the higher the score.',
            ttRecTruck: 'Wait for me!', ttRecArena: 'Street arena', ttRecOffice: 'Office', ttRecPark: 'Park', ttRecConstruction: 'Construction', ttRecLiving: 'Living room',
            'night-market_name': 'Night Market Dash',
            'night-market_tagline': 'The boss is after you. Just run.',
            'night-market_body': 'Run through a night market. Dodge scooters and carts, grab snacks and don’t get caught.',
            'sleigh_name': 'Sleigh Express',
            'sleigh_tagline': 'One night, five districts, until dawn.',
            'sleigh_body': 'Fly Santa’s sleigh through the night. Dodge what comes and drop presents down the chimneys.',
            'beam_name': 'Beam',
            'beam_tagline': 'Memorise mirrors, trace the laser.',
            'beam_body': 'Remember the mirrors. They vanish, a laser comes in, and you say where it gets out.',
            'prime-zuma_name': 'Prime Zuma',
            'prime-zuma_tagline': 'The chain is coming. Break it to nothing.',
            'prime-zuma_body': 'A chain of balls rolls toward the core. Fire primes to divide it away before it gets there.',
            pzrec_levels: 'Levels', pzrec_endless: 'Endless',
            pzrec_balanced: 'Balanced', pzrec_gnarly: 'Heavy', pzrec_blitz: 'Blitz', pzrec_hardPrimes: 'Tricky',
            pzrec_vortex: 'Vortex', pzrec_box: 'Box', pzrec_serpent: 'Serpent', pzrec_star: 'Star', pzrec_twin: 'Twin', pzrec_tri: 'Tri', pzrec_maze: 'Maze', pzrec_duo: 'Duo', pzrec_trine: 'Trine',
            'darts_name': 'Darts',
            'darts_tagline': 'One flick. Bullseye.',
            'darts_body': 'Hold, flick up, and the dart flies. Direction and speed decide where it lands.',
            'memory_name': 'Impressions',
            'memory_tagline': 'One look. How much do you remember?',
            'memory_body': 'Glance at a colour or some dots, or hear a sound, then set it again from memory.',
            'patches_name': 'Patches',
            'patches_tagline': 'A perfect fit, not a cell to spare.',
            'patches_body': 'Cut the whole board into rectangles, so that each one holds exactly one clue.',
            'hashi_name': 'Hashi',
            'hashi_tagline': 'Bridge every island.',
            'hashi_body': 'Build bridges until every island has as many as its number says. No crossings, all joined up.',
            'tango_name': 'Tango',
            'tango_tagline': 'Sun & moon balance.',
            'tango_body': 'Fill the grid with suns and moons: half of each in every line, and never three in a row.',
            'sudoku_name': 'Sudoku',
            'sudoku_tagline': 'Classic number logic.',
            'sudoku_body': 'Every row, column and box holds each number once. Work it out from the ones you have.',
            'zip_name': 'Zip',
            'zip_tagline': 'One path, every cell.',
            'zip_body': 'Draw one line from 1 through the numbers in order, until it has crossed every cell.',
            'guards_name': 'Guards',
            'guards_tagline': 'Watch every corridor.',
            'guards_body': 'Place guards so that every cell is watched, but no two guards can see each other.',
            'nonogram_name': 'Nonogram',
            'nonogram_tagline': 'Reveal the hidden picture.',
            'nonogram_body': 'The numbers at the edge say which cells to fill. Follow them and a picture appears.',
            'queens_name': 'Queens',
            'queens_tagline': 'Royal regions, one queen each.',
            'queens_body': 'One queen in every row, column and coloured region, and no two queens may touch.',
            'tangle_name': 'Tangle', 'tangle_tagline': 'A 3D toy to twist and turn.', 'tangle_body': 'A toy you can twist forever. Pull it, turn it; there is nothing to win or lose.',
            'unshackle_name': 'Unshackle',
            'unshackle_tagline': 'A different angle. A way out.',
            'unshackle_body': 'Shackles locked together in 3D. Turn them around and find the one that slides out first.',
            'fuse_name': 'Sumbreak',
            'fuse_tagline': 'Pair them up. End with one.',
            'fuse_body': 'Merge two touching tiles with the same number and it doubles. Get down to one last tile.',
        },
        zh: {
            subtitle: '一個小遊戲合輯。',
            allGames: '全部遊戲',
            filterGames: '依分類篩選遊戲',
            gameSort: '排序',
            sort_default: '預設',
            sort_popular: '熱門',
            sort_recent: '最近玩過',
            sort_released: '最新上架',
            sort_updated: '最近更新',
            sort_name: '名稱',
            listedOn: '上架',
            playedOn: '上次玩',
            updatedOn: '更新',
            signIn: '登入',
            signingIn: '登入中…',
            signInCancelled: '已取消登入，可以再試一次。',
            signInBlocked: '登入視窗遭到阻擋，請允許此網站開啟彈出式視窗後再試。',
            signInError: '登入未能完成，請再試一次。',
            signInWaiting: '尚未收到登入結果，可以重試或重新整理頁面。',
            reloadAccount: '重新整理頁面',
            accountLoading: '正在恢復登入狀態…',
            accountError: '暫時無法確認登入狀態，請重新整理後再試。',
            accessChecking: '正在確認存取權限…',
            accessError: '暫時無法確認權限，請重試。',
            retryAccess: '重試',
            signOut: '登出',
            account: '帳號',
            personalization: '個人化設定',
            claimTitle: '把這些遊戲的成績歸入你的帳號？',
            claimNote1: '這些是你的帳號還沒有、但這台裝置上有紀錄的遊戲。',
            claimNote2: '歸入後會綁定在此帳號並同步到你的其他裝置，登出後就不會再顯示；每個遊戲只歸入一次，已經玩過的不受影響。',
            claimYes: '歸入帳號',
            claimNo: '不用',
            section_wip: '開發中',
            isNew: '新',
            keepPlaying: '繼續玩',
            random: '隨機一款',
            another: '換一款',
            play: '開始玩',
            backToAll: '回到全部遊戲',
            seeAll: '看全部 {n} 款',
            gameCount: '{n} 款',
            gameCountOne: '1 款',
            kind_logic: '不趕時間，慢慢想',
            kind_action: '看反應，也看手感',
            kind_casual: '想放鬆的時候玩',
            kind_multi: '開房間，和朋友一起玩',
            wipGateMsg: '這款還在開發中，還沒對外開放。',
            wipGateStay: '再等等',
            wipGateGo: '我硬要玩',
            feedbackLink: '意見箱',
            feedbackTitle: '意見箱',
            feedbackHint: '回報問題、建議或想法。',
            feedbackAccountHint: '送出後可在「我的意見」查看紀錄與管理員回覆。',
            feedbackGuestHint: '若要追蹤意見與接收回覆，請先以 Google 帳號登入再送出。',
            feedbackPlaceholder: '寫下你的意見…',
            feedbackSend: '送出',
            feedbackCancel: '取消',
            feedbackThanks: '收到了，謝謝！',
            feedbackError: '送出失敗，請稍後再試。',
            feedbackKindLabel: '類型',
            feedbackGameLabel: '遊戲',
            feedbackKindIdea: '建議',
            feedbackKindBug: '問題回報',
            feedbackKindOther: '其他',
            feedbackGameAny: '不指定',
            menu: '選單',
            myRecords: '紀錄與成就',
            share: '分享給朋友',
            shareText: '一起來玩 GameBox！',
            shareCopied: '文字和網址複製好了，貼給朋友吧',
            recordsEmpty: '還沒有紀錄，先去玩幾場吧！',
            recPieces: '{n} 件',
            recSandbag: '沙包', recVersus: '對戰電腦', recFastestWin: '最少回合獲勝',
            recordScore: '最高分', recSurvived: '存活時間',
            recordsTab: '紀錄', recordsOther: '動作與其他',
            achievementsTab: '成就',
            recordPlace: '最佳名次',
            recTotal: '最高總傷害',
            recSpin: '最佳單轉',
            recWins: '勝/場',
            diffEasy: '簡單',
            diffNormal: '普通', diffMedium: '中等',
            diffHard: '困難',
            diffInsane: '瘋狂',
            anonLabel: '訪客',
            del: '刪除',
            confirmDelete: '確定刪除？',
            analyticsTitle: '管理後台',
            adminSection: '管理員專區',
            devMode: '開發者模式',
            devModeBadge: '開發者模式 · 遊玩不計入統計',
            soundOn: '音效開啟',
            soundOff: '已靜音',
            close: '關閉',

            tag_puzzle: '益智',
            tag_logic: '益智解謎',
            tag_action: '動作反應',
            tag_casual: '輕鬆休閒',
            tag_multi: '多人對戰',

            'rune-stones_name': '盧恩符石',
            'rune-stones_tagline': '轉珠連消，衝傷害或對戰。',
            'rune-stones_body': '拖著一顆符石走，把三顆以上同色的排在一起。消掉的顏色就是你的攻擊。',
            'colour-ladder_name': '彩球梯',
            'colour-ladder_tagline': '球一直掉，別掉錯籃子。',
            'colour-ladder_body': '彩色的球沿著直線往下掉。移動橫桿，把每顆球帶進同色的籃子。',
            'bullet-storm_name': '彈幕風暴',
            'bullet-storm_tagline': '閃避子彈，撐過風暴。',
            'bullet-storm_body': '子彈從四面八方飛來，在縫隙裡一直閃，看能撐多久。',
            'trash-toss_name': '丟垃圾',
            'trash-toss_tagline': '找準角度，蓄力入桶。',
            'trash-toss_body': '調好角度，按住蓄力，放開就把垃圾丟出去。桶口越窄，分數越高。',
            ttRecTruck: '等等我啦！', ttRecArena: '街頭競技場', ttRecOffice: '辦公室', ttRecPark: '公園', ttRecConstruction: '工地', ttRecLiving: '客廳',
            'night-market_name': '夜市逃亡',
            'night-market_tagline': '老闆在追，先跑再說。',
            'night-market_body': '在夜市裡一路往前跑，閃過機車和攤車，沿路拿小吃，別被老闆追上。',
            'sleigh_name': '雪橇快遞',
            'sleigh_tagline': '一個晚上、五個地區，飛到天亮。',
            'sleigh_body': '駕著聖誕老人的雪橇飛過冬夜，一邊閃開天上的東西，一邊把禮物丟進煙囪。',
            'beam_name': '追光',
            'beam_tagline': '記住鏡子，追蹤雷射。',
            'beam_body': '先記住鏡子的位置。鏡子消失以後雷射射進來，猜它會從哪一格出去。',
            'prime-zuma_name': '質數祖瑪',
            'prime-zuma_tagline': '球鏈逼近，拆到一顆不剩。',
            'prime-zuma_body': '球鏈沿著軌道一直往中心滾。發射質數球把上面的數字除掉，在它滾到中心以前清光。',
            pzrec_levels: '關卡', pzrec_endless: '無盡',
            pzrec_balanced: '均衡', pzrec_gnarly: '繁瑣', pzrec_blitz: '高速', pzrec_hardPrimes: '刁鑽',
            pzrec_vortex: '漩渦', pzrec_box: '方陣', pzrec_serpent: '蛇行', pzrec_star: '星形', pzrec_twin: '雙生', pzrec_tri: '三角', pzrec_maze: '迷宮', pzrec_duo: '雙環', pzrec_trine: '三環',
            'darts_name': '飛鏢',
            'darts_tagline': '手指一甩，正中紅心。',
            'darts_body': '按住往上一甩，飛鏢就射出去。方向和速度決定它落在哪裡。',
            'memory_name': '印象派',
            'memory_tagline': '只看一眼，你記得多少？',
            'memory_body': '看一眼顏色、看一眼圓點，或聽一段音，然後憑印象調回來，看看差多少。',
            'patches_name': 'Patches',
            'patches_tagline': '拼到剛剛好，一格不剩。',
            'patches_body': '把整個盤面切成一塊塊長方形，每一塊裡面剛好有一個提示。',
            'hashi_name': 'Hashi',
            'hashi_tagline': '把每座島連起來。',
            'hashi_body': '照著島上的數字搭橋，讓每座島接出剛好那麼多座橋。橋不能交叉，最後所有的島要連在一起。',
            'tango_name': 'Tango',
            'tango_tagline': '太陽與月亮的平衡。',
            'tango_body': '用太陽和月亮填滿格子。每一列、每一行兩種各一半，而且不能連續三個一樣。',
            'sudoku_name': 'Sudoku',
            'sudoku_tagline': '經典數字邏輯。',
            'sudoku_body': '每一列、每一行、每個區域裡，同一個數字只能出現一次。從已知的數字慢慢推，把空格填滿。',
            'zip_name': 'Zip',
            'zip_tagline': '一條路徑，貫穿每格。',
            'zip_body': '從 1 開始畫一條線，照數字的順序走，最後把每一格都走過。',
            'guards_name': 'Guards',
            'guards_tagline': '看守每一條走廊。',
            'guards_body': '把守衛放進走廊，讓每一格都有人看著，但守衛之間不能互相看到。',
            'nonogram_name': 'Nonogram',
            'nonogram_tagline': '還原隱藏的圖案。',
            'nonogram_body': '照著旁邊的數字把格子塗滿，藏在裡面的圖案就會出現。',
            'queens_name': 'Queens',
            'queens_tagline': '皇家領地，每區一后。',
            'queens_body': '每一列、每一行、每個顏色的區域各放一個皇后，而且皇后不能相鄰。',
            'tangle_name': 'Tangle', 'tangle_tagline': '隨手扭轉的玩具。', 'tangle_body': '一個可以一直扭的玩具。拉一拉、轉一轉，沒有輸贏。',
            'unshackle_name': '枷鎖',
            'unshackle_tagline': '轉個角度，找到出口。',
            'unshackle_body': '立體的枷鎖互相卡在一起。轉個角度看清楚，找出哪一個可以先抽走。',
            'fuse_name': 'Sumbreak',
            'fuse_tagline': '兩兩相併，合而為一。',
            'fuse_body': '把相鄰、數字一樣的兩塊合成一塊，數字會加倍。合到只剩最後一塊就過關。',
        },
    };

    // ---------------------------------------------------------------
    // Icons — inline Lucide subset (same glyphs the collections use).
    // ---------------------------------------------------------------
    var ICONS = {
        // Three interwoven loops, shared by the launcher, game and dashboard.
        tangle: '<path d="M7.6 7.5C9 1.5 15 1.5 16.4 7.5C17.1 10.8 16.3 14.1 14.4 16.2"/><path transform="rotate(120 12 13.5)" d="M7.6 7.5C9 1.5 15 1.5 16.4 7.5C17.1 10.8 16.3 14.1 14.4 16.2"/><path transform="rotate(240 12 13.5)" d="M7.6 7.5C9 1.5 15 1.5 16.4 7.5C17.1 10.8 16.3 14.1 14.4 16.2"/>',
        // custom: open wastebasket; mirror of js/arcade.js.
        'construction': '<rect x="2" y="6" width="20" height="8" rx="1"/><path d="M17 14v7M7 14v7M17 3v3M7 3v3M10 14 2.3 6.3M14 6l7.7 7.7M8 6l8 8"/>',
        'trash-2': '<path d="M4 7h16M9 3h6l1 4H8l1-4Zm-3 4 1 14h10l1-14M10 10v7m4-7v7"/>',
        // custom: two rounded links separating along a diagonal.
        unlink: '<path d="m9 15-2 2a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-2 2M9 3v2m-6 0 2 2m14 10 2 2m-6 0v2"/>',
        ladder: '<path d="M8 3v18"/><path d="M16 3v18"/><path d="M8 8h8"/><path d="M8 13h8"/><path d="M8 18h8"/>',
        // lucide: gift; mirror of js/arcade.js.
        gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
        target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
        // lucide: blend; mirror of js/arcade.js.
        blend: '<circle cx="15" cy="9" r="7"/><circle cx="9" cy="15" r="7"/>',
        // custom: a dartboard (two rings + pip) with a dart arriving from the top-right
        darts: '<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="3.5"/><circle cx="11" cy="13" r="0.5"/><path d="m11 13 9-9"/><path d="M21 4h-3m3 0v3"/>',
        stone: '<path d="M11.264 2.205A4 4 0 0 0 6.42 4.211l-4 8a4 4 0 0 0 1.359 5.117l6 4a4 4 0 0 0 4.438 0l6-4a4 4 0 0 0 1.576-4.592l-2-6a4 4 0 0 0-2.53-2.53z"/><path d="M11.99 22 14 12l7.822 3.184"/><path d="M14 12 8.47 2.302"/>',
        // lucide: graph-star (Hashi)
        'graph-star': '<path d="m12.342 9.316 1.764-3.527"/><path d="m12.59 14.545 2.35 3.759"/><path d="m13.982 12.332 4.03.447"/><path d="M5.414 17.586 8.88 14.12"/><path d="M9.025 9.742 5.317 5.505"/><circle cx="11" cy="12" r="3"/><circle cx="15" cy="4" r="2"/><circle cx="16" cy="20" r="2"/><circle cx="20" cy="13" r="2"/><circle cx="4" cy="19" r="2"/><circle cx="4" cy="4" r="2"/>',
        // lucide: layout-template, rotated 90° counter-clockwise (Patches)
        'layout-template-ccw': '<g transform="rotate(-90 12 12)"><rect width="18" height="7" x="3" y="3" rx="1"/><rect width="9" height="7" x="3" y="14" rx="1"/><rect width="5" height="7" x="16" y="14" rx="1"/></g>',
        // custom: lucide sun rays around a lucide moon crescent at the centre (Tango)
        'sun-moon-balance': '<path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/><g transform="translate(6 6) scale(0.5)" stroke-width="4"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></g>',
        'grid-3x3': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/><path d="M15 3v18"/>',
        route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
        user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
        image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
        crown: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
        // lucide: cat (modified) — two forehead stripes, like the runner (Night Market Dash); mirror of js/arcade.js
        cat: '<path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5Z"/><path d="M10 5.3v3"/><path d="M14 5.3v3"/><path d="M8 13.5v.5"/><path d="M16 13.5v.5"/><path d="M11.25 16.25h1.5L12 17l-.75-.75Z"/>',
        zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
        // lucide: combine (Sumbreak); mirror of js/puzzle.js
        combine: '<path d="M14 3a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1"/><path d="M19 3a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1"/><path d="m7 15 3 3"/><path d="m7 21 3-3H5a2 2 0 0 1-2-2v-2"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="3" width="7" height="7" rx="1"/>',
        // lucide: coins (modified) — front coin "2", back coin "3" (Prime Zuma); mirror of js/arcade.js
        coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M6.3 7.1Q6.3 5.8 8 5.8 9.7 5.8 9.7 7.3 9.7 8.6 6.3 10.2L9.8 10.2"/><g transform="rotate(12 16.3 16)"><path d="M14.8 14.1Q16 13.3 17.2 14.3 18 15.2 16.2 16.1 18 17 17.1 18 15.9 18.8 14.7 17.9"/></g>',
    };

    // Preserve the original launcher ranking (main at 17a788f) for Default.
    function defaultColorOrder(hex) {
        var rgb = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
        if (!rgb) return 360;
        var r = parseInt(rgb[1], 16) / 255, g = parseInt(rgb[2], 16) / 255, b = parseInt(rgb[3], 16) / 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
        if (max === 0 || d / max < 0.12) return 360;
        var hue;
        if (max === r) hue = ((g - b) / d) % 6;
        else if (max === g) hue = (b - r) / d + 2;
        else hue = (r - g) / d + 4;
        hue *= 60;
        return hue < 0 ? hue + 360 : hue;
    }

    function byDefaultOrder(a, b) { return defaultColorOrder(a.color) - defaultColorOrder(b.color); }

    function iconSvg(name) {
        var inner = ICONS[name];
        if (!inner) return '';
        return '<svg class="icon" viewBox="0 0 24 24" width="1em" height="1em"'
            + ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"'
            + ' stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
    }

    // ---------------------------------------------------------------
    // State + helpers
    // ---------------------------------------------------------------
    var LANG_KEY = 'gamebox:lang';
    var SUPPORTED = ['en', 'zh'];
    // Stored JSON-encoded to match the game engines' writeJSON/readJSON on the
    // same shared key (they JSON.stringify the value) — otherwise the engine's
    // JSON.parse on a raw "zh" throws and silently falls back to English.
    var lang = 'en';
    (function () {
        var raw = null;
        try { raw = localStorage.getItem(LANG_KEY); } catch (e) { /* storage blocked: follow the browser */ }
        if (raw == null) {
            // First visit: the first of the browser's preferred languages that we offer.
            // Each game page's <head> applies the same rule before it paints.
            var prefs = [].concat(navigator.languages || [], navigator.language || []);
            var pref = prefs.filter(function (l) { return /^(zh|en)\b/i.test(l); })[0] || 'en';
            lang = /^zh/i.test(pref) ? 'zh' : 'en';
        } else {
            try {
                var v = JSON.parse(raw);
                if (typeof v === 'string') lang = v;
            } catch (e) {
                if (SUPPORTED.indexOf(raw) !== -1) lang = raw; // tolerate a legacy raw value
            }
        }
        if (SUPPORTED.indexOf(lang) === -1) lang = 'en';
        // Normalise storage to the JSON form the engines expect, so a legacy
        // raw value self-heals even if the user never toggles again.
        try { localStorage.setItem(LANG_KEY, JSON.stringify(lang)); } catch (e) {}
    })();
    var activeTag = null; // null = show all
    var SORT_KEY = 'gamebox:launcher-sort';
    // A saved 'color' (the colour sort, since removed) falls back to Default.
    var sortOptions = ['default', 'popular', 'recent', 'released', 'updated', 'name'];
    var activeSort = 'default';
    try {
        var savedSort = localStorage.getItem(SORT_KEY);
        if (sortOptions.includes(savedSort)) activeSort = savedSort;
    } catch (_) { /* Keep the default when storage is unavailable. */ }
    var gameDates = {
        released: window.GameBoxGameReleases || {},
        updated: window.GameBoxGameUpdates || {}
    };
    // When each game was last opened by whoever this device's records belong to now
    // (js/site-analytics.js writes it, js/cloud-sync.js syncs an account's list).
    function recentDates() {
        var out = {};
        try {
            var scope = localStorage.getItem('arcadeGames:activeScope') || 'guest';
            var mine = (JSON.parse(localStorage.getItem('gamebox:recent-games')) || {})[scope] || {};
            GAMES.forEach(function (g) {
                var at = mine[g.href.split('/').pop()];
                if (typeof at === 'number' && isFinite(at) && at > 0) out[g.href] = new Date(at).toISOString();
            });
        } catch (_) { /* Unreadable storage: nothing counts as played. */ }
        return out;
    }
    function sortDates() { return activeSort === 'recent' ? recentDates() : gameDates[activeSort]; }
    // Popular: public play counts of the last two weeks (js/game-popularity.js), read once
    // the sort is chosen. Until they arrive, or when they cannot be read, the games keep
    // their default order.
    var popularPlays = null, popularLoading = false;
    function loadPopular() {
        var popularity = window.GameBoxPopularity;
        if (popularPlays || popularLoading || !popularity) return;
        var source = (window.GAMEBOX_STATS_TARGET && window.GAMEBOX_STATS_TARGET.plays) || {};
        var database = source.database || (window.FIREBASE_ROOMS && window.FIREBASE_ROOMS.databaseURL);
        popularPlays = popularity.cached({ database: database });
        if (popularPlays) return;
        popularLoading = true;
        popularity.load({ database: database, ns: source.ns }).then(function (plays) {
            popularLoading = false;
            if (!plays) return;
            popularPlays = plays;
            if (activeSort === 'popular') animateHome(renderGrid);
        });
    }
    function popularScores() {
        var popularity = window.GameBoxPopularity;
        if (!popularPlays || !popularity) return {};
        var releases = {};
        Object.keys(gameDates.released).forEach(function (href) { releases[popularity.gameKey(href)] = gameDates.released[href]; });
        return popularity.scores(popularPlays, Date.now(), releases);
    }
    var adminUnlock = false, vipUnlock = false;
    var accountUser;              // undefined = restoring; null = confirmed signed out
    var authFailed = false, authObserved = false;
    var loginAttempt = null, loginMessage = '';
    var roleState = 'loading', roleEpoch = 0, roleClient = null;
    var pendingAccess = null;
    var personalization = null;
    var feedback = null;
    var notifications = null;

    function t(key) {
        var table = STRINGS[lang] || STRINGS.en;
        return (table[key] != null) ? table[key] : (STRINGS.en[key] != null ? STRINGS.en[key] : key);
    }

    function kind(id) { return TAGS.filter(function (tag) { return tag.id === id; })[0]; }
    function tagged(tagId) { return GAMES.filter(function (g) { return g.tags.indexOf(tagId) !== -1; }); }
    function pageOf(g) { return g.href.split('/').pop().replace('.html', ''); }     // its clip is assets/previews/<page>.mp4
    function howMany(n) { return n === 1 ? t('gameCountOne') : t('gameCount').replace('{n}', n); }

    function visibleGames() {
        var games = activeTag ? tagged(activeTag) : GAMES.slice();
        return sorted(games).sort(function (a, b) { return !!a.wip - !!b.wip; });     // unfinished games always last
    }

    function sorted(games) {
        var dates = sortDates();
        if (dates) {
            return games.sort(function (a, b) {
                var aTime = Date.parse(dates[a.href]) || 0;
                var bTime = Date.parse(dates[b.href]) || 0;
                return bTime - aTime || byDefaultOrder(a, b);
            });
        }
        if (activeSort === 'popular') {
            var scores = popularScores(), key = window.GameBoxPopularity ? window.GameBoxPopularity.gameKey : String;
            return games.sort(function (a, b) {
                return (scores[key(b.href)] || 0) - (scores[key(a.href)] || 0)
                    || byDefaultOrder(a, b);
            });
        }
        if (activeSort === 'name') {
            var collator = new Intl.Collator(lang === 'zh' ? 'zh-Hant-TW' : 'en', { numeric: true, sensitivity: 'base' });
            return games.sort(function (a, b) {
                return collator.compare(t(a.id + '_name'), t(b.id + '_name')) || byDefaultOrder(a, b);
            });
        }
        return games.sort(function (a, b) { return isNew(b) - isNew(a) || (isNew(a) ? newest.indexOf(a.id) - newest.indexOf(b.id) : 0); });
    }
    // The three that came out last.
    var newest = GAMES.filter(function (g) { return !g.wip && gameDates.released[g.href]; })
        .sort(function (a, b) { return Date.parse(gameDates.released[b.href]) - Date.parse(gameDates.released[a.href]); })
        .slice(0, 3).map(function (g) { return g.id; });
    function isNew(g) { return newest.indexOf(g.id) !== -1; }

    // ---------------------------------------------------------------
    // Render
    // ---------------------------------------------------------------
    // Menu entries in index.html. The launcher labels and opens its own entries;
    // feedback.js labels and opens My feedback (not listed here).
    // `admin` entries are shown only once the account is confirmed as an admin.
    var MENU = [
        { id: 'drawer-personalization', label: 'personalization', open: function () { if (personalization) personalization.show(); } },
        { id: 'drawer-records', label: 'myRecords', open: function () { showRecords(); } },
        { id: 'drawer-share', label: 'share', open: function () { shareSite(); } },
        { id: 'drawer-feedback', label: 'feedbackLink', open: function () { showFeedback(); } },
        { id: 'footer-feedback', label: 'feedbackLink', open: function () { showFeedback(); } },   // the foot of the page
        { id: 'drawer-analytics-admin', label: 'analyticsTitle', admin: true },
        { id: 'drawer-dev-mode', admin: true, open: function () { setDevMode(!devMode()); } },
    ];

    // Developer mode: js/site-analytics.js reads this per-device flag and stops counting
    // plays, so an admin testing games does not inflate the statistics. Signing out
    // (js/net/net.js) clears it, and so does a settled role check that finds no admin.
    var DEV_MODE_KEY = 'gamebox:dev-mode';
    function devMode() {
        try { return JSON.parse(localStorage.getItem(DEV_MODE_KEY)) === true; } catch (_) { return false; }
    }
    function setDevMode(on) {
        try {
            if (on) localStorage.setItem(DEV_MODE_KEY, 'true');
            else localStorage.removeItem(DEV_MODE_KEY);
        } catch (_) { /* Storage refused: the switch shows what is actually stored. */ }
        paintDevMode();
    }
    // Another tab turning developer mode on or off (or signing out) repaints this one too.
    window.addEventListener('storage', function (e) { if (e.key === DEV_MODE_KEY || e.key === null) paintDevMode(); });
    function paintDevMode() {
        var on = devMode();
        var sw = document.getElementById('drawer-dev-mode');
        if (sw) sw.setAttribute('aria-checked', on ? 'true' : 'false');
        var badge = document.getElementById('dev-mode-badge');
        if (badge) { badge.hidden = !on; badge.textContent = t('devModeBadge'); }
    }

    function renderChrome() {
        document.documentElement.lang = (lang === 'zh') ? 'zh-Hant' : 'en';
        document.getElementById('app-subtitle').textContent = t('subtitle');
        var idText = function (id, s) { var n = document.getElementById(id); if (n) n.textContent = s; };
        idText('drawer-title', t('menu'));
        idText('drawer-account-label', t('account'));
        idText('drawer-admin-label', t('adminSection'));
        MENU.forEach(function (item) { if (item.label) idText(item.id, t(item.label)); });
        idText('drawer-dev-mode-label', t('devMode'));
        paintDevMode();
        var menuB = document.getElementById('menu-btn'); if (menuB) menuB.setAttribute('aria-label', t('menu'));
        idText('header-records-label', t('myRecords'));
        var recB = document.getElementById('header-records'); if (recB) recB.setAttribute('aria-label', t('myRecords'));
        var dClose = document.getElementById('drawer-close'); if (dClose) dClose.setAttribute('aria-label', t('close'));
        syncSound();
        var sort = document.getElementById('game-sort');
        sort.setAttribute('aria-label', t('gameSort'));
        Array.from(sort.options).forEach(function (option) { option.textContent = t('sort_' + option.value); });
        sort.value = activeSort;
        // The language there is besides this one, in its own words.
        var other = document.getElementById('footer-lang');
        other.dataset.lang = lang === 'zh' ? 'en' : 'zh'; other.lang = lang === 'zh' ? 'en' : 'zh-Hant';
        other.textContent = lang === 'zh' ? 'English' : '中文';
        renderAccount(accountUser);   // re-localise the account control on language change
        if (personalization) personalization.refreshLocale();
        if (feedback) feedback.refreshLocale();
        if (notifications) notifications.refresh();
    }

    // Rebuilt only when their labels change (language); choosing one just moves the pressed
    // state, so focus and the CSS colour transition survive. Pressing it again lets go.
    function renderFilter() {
        var nav = document.getElementById('tag-filter');
        nav.setAttribute('aria-label', t('filterGames'));
        nav.replaceChildren.apply(nav, TAGS.map(function (tag) {
            var btn = textEl('button', 'tag-chip', t('tag_' + tag.id));
            btn.type = 'button';
            btn.dataset.tag = tag.id;
            btn.style.setProperty('--k', tag.color);
            btn.addEventListener('click', function () { setTag(activeTag === tag.id ? null : tag.id); });
            return btn;
        }));
        syncFilter();
    }

    function syncFilter() {
        document.getElementById('game-sort').classList.toggle('is-set', activeSort !== 'default');   // an icon until something is chosen
        document.querySelectorAll('#tag-filter .tag-chip').forEach(function (chip) { chip.setAttribute('aria-pressed', String(chip.dataset.tag === activeTag)); });
    }

    // Another list, order or language: the new one eases in where the old one was.
    var reducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    function animateHome(update) {
        update();
        var grid = document.getElementById('games-grid');
        if (!grid.animate || (reducedMotion && reducedMotion.matches) || document.hidden) return;
        grid.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    }

    // One game on top, picked at random: as often one not played yet as one not played for a while, so
    // that games somebody leaves alone for a reason are never all they are offered. "Another one" goes on
    // the same way through all the finished games; the last three played, already on top, come at the end.
    var spotlight = { deck: null, at: 0, clip: null };
    function shuffled(list) {
        for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = list[i]; list[i] = list[j]; list[j] = x; }
        return list;
    }
    function spotlightDeck() {
        var played = recentDates(), deck = [];
        function when(g) { return Date.parse(played[g.href]) || 0; }
        var known = GAMES.filter(when).sort(function (a, b) { return when(a) - when(b); }), last = known.splice(-3);
        function finished(g) { return !g.wip; }
        known = known.filter(finished);
        var fresh = shuffled(GAMES.filter(function (g) { return finished(g) && !when(g); }));
        var old = shuffled(known.slice(0, 6)).concat(shuffled(known.slice(6)));      // the longest ago first
        // Half and half, but a side with fewer than three games gets less, or the same one would come up every other visit.
        while (fresh.length || old.length) {
            var a = Math.min(fresh.length, 3), b = Math.min(old.length, 3);
            deck.push((Math.random() < b / (a + b) ? old : fresh).shift());
        }
        return deck.concat(shuffled(last.filter(finished)));
    }
    function renderSpotlight(focus) {
        var root = document.getElementById('spotlight'), g;
        spotlight.deck = spotlight.deck || spotlightDeck();
        g = spotlight.deck[spotlight.at % spotlight.deck.length];
        if (spotlight.clip) spotlight.clip.stop();
        var clip = spotlight.clip = window.GameBoxPreview.screen(pageOf(g));
        var frame = document.createElement('a'), words = document.createElement('div'), actions = document.createElement('div');
        var play = textEl('a', 'game-play', t('play')), next = textEl('button', 'spotlight-next', t('another'));
        root.style.setProperty('--k', kind(g.tags[0]).color);
        root.dataset.game = g.id;
        root.setAttribute('aria-label', t('random'));
        frame.className = 'spotlight-frame'; frame.tabIndex = -1; frame.setAttribute('aria-hidden', 'true');
        frame.href = play.href = g.href;
        frame.append(clip);
        words.className = 'spotlight-words'; actions.className = 'spotlight-actions';
        next.type = 'button';
        next.addEventListener('click', function () { spotlight.at++; renderSpotlight(true); });
        actions.append(play, next);
        words.append(textEl('p', 'spotlight-label', t('random')), textEl('h2', '', t(g.id + '_name')), textEl('p', 'spotlight-text', t(g.id + '_body')), actions);
        root.replaceChildren(frame, words);
        if (focus) next.focus({ preventScroll: true });
        // Once, when the page itself has everything it needs; then it rests on its last picture.
        function start() { setTimeout(function () { if (spotlight.clip === clip && !document.hidden) clip.play(); }, 500); }
        if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
    }

    // As it opens, the page lists the games by kind. A kind or a sorting asks for one list of its
    // own, under a heading with the way back.
    function renderGrid() {
        var catalog = document.getElementById('games-grid');
        renderRecent();
        var games = visibleGames(), dates = sortDates(), index = 0;
        var whole = !activeTag && activeSort === 'default';
        // Short dates: month and day, plus the year only when it is not this year.
        var dateLocale = lang === 'zh' ? 'zh-TW' : 'en';
        var thisYear = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Taipei' }).format(new Date());
        function dated(g) {
            if (!dates || !dates[g.href]) return null;
            var d = new Date(dates[g.href]), sameYear = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Taipei' }).format(d) === thisYear;
            var time = textEl('time', 'game-card-date', t(activeSort === 'released' ? 'listedOn' : activeSort === 'recent' ? 'playedOn' : 'updatedOn') + ' '
                + new Intl.DateTimeFormat(dateLocale, sameYear ? { month: 'short', day: 'numeric', timeZone: 'Asia/Taipei' }
                    : { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Taipei' }).format(d));
            time.dateTime = dates[g.href];
            return time;
        }
        function section(name, title, line, button, list) {
            var root = document.createElement('section'), head = document.createElement('div'), grid = document.createElement('div');
            root.className = 'games-section games-section-' + name; root.setAttribute('aria-label', title);
            head.className = 'games-section-head'; grid.className = 'games-grid';
            grid.dataset.noSwipe = '';
            head.append(textEl('h2', 'games-section-title', title), textEl('p', '', line), button);
            list.forEach(function (g) { grid.append(gameCard(g, dated(g), index++)); });
            root.append(head, grid);
            return root;
        }
        if (whole) {
            catalog.replaceChildren.apply(catalog, TAGS.filter(function (tag) { return tag.id !== 'multi'; }).map(function (tag) {
                // Phones: two rows that slide sideways, so the whole kind is behind this button.
                var more = textEl('button', 'games-section-more', t('seeAll').replace('{n}', tagged(tag.id).length));
                more.type = 'button'; more.setAttribute('aria-label', t('tag_' + tag.id) + ' · ' + more.textContent);
                more.addEventListener('click', function () { setTag(tag.id); document.querySelector('.game-discovery').scrollIntoView({ block: 'start' }); });
                return section(tag.id, t('tag_' + tag.id), t('kind_' + tag.id), more, games.filter(function (g) { return g.tags[0] === tag.id; }));
            }));
            return;
        }
        var back = textEl('button', 'games-section-back', t('backToAll'));
        back.type = 'button';
        back.addEventListener('click', showAll);
        catalog.replaceChildren(section('list', activeTag ? t('tag_' + activeTag) : t('sort_' + activeSort), howMany(games.length), back, games));
    }
    function showAll() {
        animateHome(function () {
            activeTag = null;
            setSort('default');
            syncFilter();
            renderGrid();
        });
    }
    function setSort(value) {
        activeSort = document.getElementById('game-sort').value = value;
        try { localStorage.setItem(SORT_KEY, activeSort); } catch (_) { /* The selection still applies to this page. */ }
    }

    // The last three games played, under the title: straight back in, without the preview.
    function renderRecent() {
        var played = recentDates(), row = document.getElementById('recent-row');
        var games = GAMES.filter(function (g) { return played[g.href]; })
            .sort(function (a, b) { return Date.parse(played[b.href]) - Date.parse(played[a.href]); }).slice(0, 3);
        document.getElementById('recent-games').hidden = !games.length;
        document.getElementById('recent-title').textContent = t('keepPlaying');
        row.replaceChildren.apply(row, games.map(function (g) {
            var link = document.createElement('a'), art = drawing(g);
            link.className = 'recent-game';
            link.href = g.href;
            art.className = 'recent-art';
            link.append(art, textEl('span', 'recent-name', t(g.id + '_name')));
            if (g.wip) link.addEventListener('click', function (ev) { guardWip(ev, g.href); });
            return link;
        }));
    }

    function drawing(g) {
        var art = document.createElement('span');
        art.className = 'game-art';
        art.style.setProperty('--k', kind(g.tags[0]).color);
        art.innerHTML = window.GameBoxArt(g.id);
        return art;
    }
    // A card shows the game first (js/game-preview.js); a new tab or window still gets the game itself.
    function gameCard(g, date, index) {
        var card = document.createElement('a'), art = drawing(g), note = g.wip ? t('section_wip') : isNew(g) ? t('isNew') : '';
        card.className = 'game-card';
        card.style.setProperty('--card-index', index);
        card.dataset.game = g.id;
        card.href = g.href;
        card.setAttribute('aria-haspopup', 'dialog');
        if (g.wip) card.dataset.wip = '';
        if (note) art.append(textEl('span', 'game-card-note', note));
        if (date) art.append(date);
        card.append(art, textEl('strong', 'game-name', t(g.id + '_name')), textEl('small', 'game-tagline', t(g.id + '_tagline')));
        card.addEventListener('pointerdown', function () { window.GameBoxPreview.load(pageOf(g)); });
        card.addEventListener('click', function (ev) {
            if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) { if (g.wip) guardWip(ev, g.href); return; }
            ev.preventDefault();
            window.GameBoxPreview.open({
                page: pageOf(g), name: t(g.id + '_name'), text: t(g.id + '_body'), href: card.href, from: art, words: { play: t('play'), close: t('close') },
                // The question of an unfinished game waits until this window is gone: it would lie under it.
                onPlay: g.wip && function (event, close) { guardWip(event, card.href, close); },
                opened: overlayOpened, closed: overlayClosed,
            });
        });
        return card;
    }
    // Decide on click so confirming the account's role never rebuilds the grid.
    function guardWip(ev, href, before) {
        if (adminUnlock || vipUnlock) return;
        ev.preventDefault();
        Promise.resolve(before && before()).then(function () { requestWipAccess(href); });
    }

    // Keep the user's click while identity and permissions are pending.
    function accessState() {
        if (adminUnlock || vipUnlock) return 'allowed';
        if (authFailed) return 'error';
        if (accountUser === undefined) return 'loading';
        if (!accountUser || accountUser.anon) return 'denied';
        return roleState === 'ready' ? 'denied' : roleState;
    }
    function settleAccess() {
        if (!pendingAccess || pendingAccess.timedOut) return;
        var state = accessState(), intent = pendingAccess;
        if (state === 'allowed' || state === 'denied') {
            intent.modal.close();
            if (state === 'allowed') leaveTo(intent.href);
            else openWipGate();
            return;
        }
        intent.message.textContent = t(state === 'error' ? 'accessError' : 'accessChecking');
        intent.retry.hidden = state !== 'error';
        intent.message.setAttribute('aria-busy', state === 'loading' ? 'true' : 'false');
    }
    function requestWipAccess(href) {
        if (accessState() === 'denied') { openWipGate(); return; }
        if (pendingAccess) pendingAccess.modal.close();
        var m = openModal(t('accessChecking'));
        m.ov.dataset.accessCheck = 'true';
        var message = document.createElement('p'); message.setAttribute('role', 'status');
        var retry = document.createElement('button'); retry.type = 'button'; retry.className = 'account-btn'; retry.textContent = t('retryAccess');
        m.body.appendChild(message); m.body.appendChild(retry);
        var intent = { modal: m, href: href, message: message, retry: retry, timedOut: false };
        pendingAccess = intent;
        function armTimeout() {
            clearTimeout(intent.timer);
            intent.timer = setTimeout(function () {
                if (pendingAccess !== intent) return;
                intent.timedOut = true; message.textContent = t('accessError');
                message.setAttribute('aria-busy', 'false'); retry.hidden = false;
            }, 12000);
        }
        m.onClose = function () { clearTimeout(intent.timer); if (pendingAccess === intent) pendingAccess = null; };
        retry.addEventListener('click', function () {
            intent.timedOut = false;
            if (accountUser && !accountUser.anon && accessState() !== 'allowed') refreshRoles(true);
            armTimeout(); settleAccess();
        });
        armTimeout(); settleAccess();
    }

    function openWipGate() {
        var c = confirmCard([textEl('p', 'wip-gate-msg', t('wipGateMsg'))], t('wipGateStay'), t('wipGateGo'));
        var dialog = openDialog(c.card, {
            focus: function () { c.stay.focus(); },
        });
        c.stay.addEventListener('click', dialog.close);
        c.go.addEventListener('click', function () {
            leaveTo('https://youtu.be/dQw4w9WgXcQ');
        });
    }

    // Brief auto-dismissing toast.
    function showToast(text) {
        var el = document.createElement('div');
        el.className = 'wip-toast';
        el.textContent = text;
        document.body.appendChild(el);
        requestAnimationFrame(function () { el.classList.add('show'); });
        setTimeout(function () {
            el.classList.remove('show');
            setTimeout(function () { el.remove(); }, 300);
        }, 2600);
    }

    function shareSite() {
        var S = window.GameBoxShare;
        S.site(t('shareText')).then(function (how) { if (how !== 'shared') showToast(how === 'copied' ? t('shareCopied') : S.SITE); });
    }

    // Feedback submission; account history and replies live in js/feedback.js.
    function showFeedback() {
        var hint = textEl('p', 'feedback-hint', t('feedbackHint') + ' ' + t(accountUser && !accountUser.anon ? 'feedbackAccountHint' : 'feedbackGuestHint'));
        // Category + target-game selectors (both optional context for triage).
        var row = document.createElement('div'); row.className = 'feedback-row';
        var kindSel = document.createElement('select'); kindSel.className = 'feedback-select gb-select';
        var kindAny = document.createElement('option'); kindAny.value = ''; kindAny.textContent = t('feedbackGameAny'); kindSel.appendChild(kindAny);
        [['idea', 'feedbackKindIdea'], ['bug', 'feedbackKindBug'], ['other', 'feedbackKindOther']].forEach(function (p) {
            var o = document.createElement('option'); o.value = p[0]; o.textContent = t(p[1]); kindSel.appendChild(o);
        });
        var gameSel = document.createElement('select'); gameSel.className = 'feedback-select gb-select';
        var any = document.createElement('option'); any.value = ''; any.textContent = t('feedbackGameAny'); gameSel.appendChild(any);
        GAMES.forEach(function (g) { var o = document.createElement('option'); o.value = g.id; o.textContent = gameName(g.id); gameSel.appendChild(o); });
        var kindLab = document.createElement('label'); kindLab.className = 'feedback-field';
        var ks = document.createElement('span'); ks.textContent = t('feedbackKindLabel'); kindLab.appendChild(ks); kindLab.appendChild(kindSel);
        var gameLab = document.createElement('label'); gameLab.className = 'feedback-field';
        var gs = document.createElement('span'); gs.textContent = t('feedbackGameLabel'); gameLab.appendChild(gs); gameLab.appendChild(gameSel);
        row.appendChild(kindLab); row.appendChild(gameLab);
        var ta = document.createElement('textarea'); ta.className = 'feedback-input'; ta.maxLength = 2000; ta.rows = 4; ta.placeholder = t('feedbackPlaceholder');
        var c = confirmCard([textEl('p', 'wip-gate-msg', t('feedbackTitle')), hint, row, ta], t('feedbackCancel'), t('feedbackSend'));
        var card = c.card, send = c.go;
        card.classList.add('form-card');
        card.setAttribute('aria-label', t('feedbackTitle'));
        var dialog = openDialog(card);
        var ov = dialog.ov, close = dialog.close;
        ov.dataset.feedbackComposer = 'true';
        c.stay.addEventListener('click', close);
        send.addEventListener('click', function () {
            var text = (ta.value || '').trim();
            if (!text) { ta.focus(); return; }
            send.disabled = true;
            whenNet(function (N) {
                if (!N || !N.ok || !N.feedback) { showToast(t('feedbackError')); send.disabled = false; return; }
                // Feedback needs a signed-in user; fall back to a silent guest sign-in
                // so visitors who never logged in can still send.
                var ready = (N.currentUser && N.currentUser()) ? Promise.resolve() : Promise.resolve(N.signInGuest && N.signInGuest());
                ready.then(function () { if (ov.isConnected) return N.feedback({ text: text, lang: lang, kind: kindSel.value || null, game: gameSel.value || null }); })
                    .then(function () { if (ov.isConnected) { showToast(t('feedbackThanks')); close(); } })
                    .catch(function () { if (ov.isConnected) { showToast(t('feedbackError')); send.disabled = false; } });
            });
        });
    }

    // --- Global sound toggle (shared with every game via `gamebox:muted`) --------
    var MUTE_KEY = 'gamebox:muted';
    function isMuted() { try { return /^(1|true)$/.test(localStorage.getItem(MUTE_KEY)); } catch (e) { return false; } }
    function setMuted(m) { try { localStorage.setItem(MUTE_KEY, String(!!m)); } catch (e) { /* ignore */ } syncSound(); }
    function syncSound() {
        var b = document.getElementById('sound-btn'); if (!b) return;
        var m = isMuted();
        b.classList.toggle('is-muted', m);
        var label = t(m ? 'soundOff' : 'soundOn');
        b.setAttribute('aria-label', label); b.title = label;
    }

    // --- "Records & achievements" — reads the live localStorage, i.e. the CURRENT identity's
    // records (sign-in swaps these to the account's cloud data; see cloud-sync.js).
    // Returns per-game blocks, each with a line per difficulty / mode. --------------
    function rdLocal(k) { try { var r = localStorage.getItem(k); return r == null ? null : JSON.parse(r); } catch (e) { return null; } }
    function placeLabel(n) { return (lang === 'zh') ? ('第 ' + n + ' 名') : ('#' + n); }
    function diffLabel(m) {
        if (m === 'easy') return t('diffEasy');
        if (m === 'normal') return t('diffNormal');
        if (m === 'hard') return t('diffHard');
        return m;
    }
    var DIFF_ORDER = { easy: 0, normal: 1, hard: 2 };
    // A group of records is a table where the keys have two parts (size and difficulty, place
    // and difficulty): `cols` names the columns, `rows` holds one cell per column, null where
    // there is no record. Otherwise it is a list of `lines`, each a name and a value.
    // cells: [{ row, col (index), v }], rows in the order they first appear.
    function recTable(title, cols, cells) {
        var rows = [], at = {};
        cells.forEach(function (c) {
            if (!at['$' + c.row]) rows.push(at['$' + c.row] = { k: c.row, cells: cols.map(function () { return null; }) });
            at['$' + c.row].cells[c.col] = c.v;
        });
        return { title: title, cols: cols, rows: rows };
    }
    function diffCols() { return ['easy', 'normal', 'hard'].map(diffLabel); }
    function puzzleCols() { return [t('diffEasy'), t('diffMedium'), t('diffHard')]; }   // as js/puzzle.js names them
    // Build one record block per game in the original catalog order. Stale non-GAMES score keys are
    // ignored. Each game type reads its own storage shape.
    function beamGroups(P) {
        var TIERS = ['diffEasy', 'diffNormal', 'diffHard', 'diffInsane'], cells = [];
        for (var n = 0; n < 32; n++) {
            var st = rdLocal(P + ':beam:solo:n' + n);
            if (st && st.best) cells.push({ row: t(TIERS[Math.min((n / 4) | 0, 3)]), col: n % 4, v: placeLabel(st.best) });
        }
        return cells.length ? [recTable(null, ['I', 'II', 'III', 'IV'], cells)] : [];
    }
    // Rune Stones: Sandbag (best total damage and best spin per difficulty) and Versus CPU
    // (fewest rounds to a win and best spin per difficulty), as two groups.
    function runeGroups(P) {
        var rp = rdLocal(P + ':prefs:rune-stones') || {}, sb = rp.sandbox || {}, rounds = rp.bestRounds || {}, spins = rp.bestSpin || {};
        var sand = [], versus = [];
        function add(list, row, lv, value) {
            if (typeof value === 'number' && DIFF_ORDER[lv] != null) list.push({ row: t(row), col: DIFF_ORDER[lv], v: value.toLocaleString() });
        }
        ['bestTotal', 'bestSpin'].forEach(function (kind) {
            Object.keys(sb).forEach(function (lv) { add(sand, kind === 'bestTotal' ? 'recTotal' : 'recSpin', lv, (sb[lv] || {})[kind]); });
        });
        Object.keys(rounds).forEach(function (lv) { add(versus, 'recFastestWin', lv, rounds[lv]); });
        Object.keys(spins).forEach(function (lv) { add(versus, 'recSpin', lv, spins[lv]); });
        var groups = [];
        if (sand.length) groups.push(recTable('recSandbag', diffCols(), sand));
        if (versus.length) groups.push(recTable('recVersus', diffCols(), versus));
        return groups;
    }
    // A game's stored score keys ARE the source of truth; we show EVERY recorded best.
    // An OPTIONAL per-game schema (REC_SCHEMA) turns raw keys into named, ordered GROUPS
    // with pretty labels; a game with NO schema falls back to a generic group (a table of
    // easy/normal/hard, then default→High score, else the raw key). So adding a
    // game needs nothing here — a schema is purely opt-in polish, and nothing is ever
    // hidden. Renamed/stale keys are pruned at the source by the CloudSync record
    // migrations, so there is no per-game whitelist to keep in sync.
    function recLabel(m) { return (m === 'default') ? t('recordScore') : m; }
    function byKey(a, b) { return a.localeCompare(b, 'en', { numeric: true }); }   // natural: L1-2 before L1-10
    function tFb(k) { var s = t(k); return s === k ? k.replace(/^pzrec_/, '') : s; }   // t() with a raw-id fallback for any schema key that has no string yet

    // Per-game record schema: ordered groups, each { title (i18n key), match(key)→bool } and
    // either label(key)→text for a list or, for a table, cols (keys in order), col(key),
    // colLabel(col) and row(key)→text; both take value(number, key)→text. A long list has
    // `across`: that many to a row under the game's name, `part(key)` starting a new row. The ONE place that describes a game's record layout.
    var REC_SCHEMA = {
        'trash-toss': [
            { title: null, match: function (k) { return k.indexOf('cpu-') === 0; }, cols: ['easy', 'normal', 'hard'], colLabel: diffLabel, col: function (k) { return k.split('-')[2]; },
                row: function (k) { return t({ truck: 'ttRecTruck', arena: 'ttRecArena', living: 'ttRecLiving', construction: 'ttRecConstruction', park: 'ttRecPark' }[k.split('-')[1]] || 'ttRecOffice'); } },
        ],
        'night-market': [
            { title: null, match: function (k) { return k === 'run'; }, label: function () { return t('recordScore'); } },
        ],
        'prime-zuma': [
            { title: 'pzrec_levels', across: 3, match: function (k) { return k.charAt(0) === 'L'; }, label: function (k) { return k.slice(1); }, part: function (k) { return k.split('-')[0]; } },
            { title: 'pzrec_endless', across: 2, match: function (k) { return k.indexOf('E-') === 0; }, label: function (k) { var p = k.split('-'); return tFb('pzrec_' + p[1]) + ' · ' + tFb('pzrec_' + p[2]); } },
        ],
    };
    // Bullet Storm records seconds survived, not points: show them as a time.
    function recValue(gameId, value) { return gameId === 'bullet-storm' ? fmtTime(value * 1000) : value.toLocaleString(); }
    function genericGroups(best, keys, gameId) {
        var levels = keys.filter(function (m) { return DIFF_ORDER[m] != null; }), others = keys.filter(function (m) { return DIFF_ORDER[m] == null; }), groups = [];
        if (levels.length) groups.push(recTable(null, diffCols(), levels.map(function (m) { return { row: t(gameId === 'bullet-storm' ? 'recSurvived' : 'recordScore'), col: DIFF_ORDER[m], v: recValue(gameId, best[m]) }; })));
        others.sort(function (a, b) { return a === 'default' ? -1 : b === 'default' ? 1 : byKey(a, b); });
        if (others.length) groups.push({ title: null, lines: others.map(function (m) { return { k: recLabel(m), v: recValue(gameId, best[m]) }; }) });
        return groups;
    }
    function schemaGroup(grp, best, keys) {
        function text(m) { return grp.value ? grp.value(best[m], m) : best[m].toLocaleString(); }
        if (!grp.cols) return { title: grp.title, across: grp.across, lines: keys.map(function (m, i) { return { k: grp.label(m), v: text(m), first: !!grp.part && (!i || grp.part(m) !== grp.part(keys[i - 1])) }; }) };
        return recTable(grp.title, grp.cols.map(grp.colLabel), keys.map(function (m) { return { row: grp.row(m), col: grp.cols.indexOf(grp.col(m)), v: text(m) }; }));
    }
    function scoreGroups(P, g) {
        var d = rdLocal(P + ':scores:' + g.id), best = d && d.best;
        if (!best) return [];
        var keys = Object.keys(best).filter(function (m) { return typeof best[m] === 'number'; }), schema = REC_SCHEMA[g.id];
        if (g.id === 'trash-toss') keys = keys.filter(function (key) { return /^cpu-(office|living|park|arena|construction|truck)-(easy|normal|hard)$/.test(key); });
        // 'default' is the retired 2D game, another road with other rules: kept, not shown.
        if (g.id === 'night-market') keys = keys.filter(function (key) { return key === 'run'; });
        // Achievements have their own tab (js/achievements.js). Sleigh Express has nothing else:
        // its old scores stay stored, and its starting points are for the game page alone.
        // Nor are the levels Prime Zuma marks as cleared (clear_<level>) a record.
        keys = keys.filter(function (key) { return !/^(ach|clear)_/.test(key); });
        if (g.id === 'sleigh') return [];
        if (!schema) return genericGroups(best, keys, g.id);
        var used = {}, groups = [];
        schema.forEach(function (grp) {
            var mk = keys.filter(function (m) { return !used[m] && grp.match(m) && (!grp.cols || grp.cols.indexOf(grp.col(m)) !== -1); }).sort(byKey);
            mk.forEach(function (m) { used[m] = 1; });
            if (mk.length) groups.push(schemaGroup(grp, best, mk));
        });
        var rest = keys.filter(function (m) { return !used[m]; });   // keys matching no group → trailing generic group (never hide anything)
        return groups.concat(genericGroups(best, rest, g.id));
    }

    // Puzzle games (js/puzzle.js): the fastest time per board, i.e. per
    // "<size>x<size>:<difficulty>" bucket of puzzleGames:solves:<id>. How many were solved is kept there too, but is not a
    // record; nor is a board solved only before times were kept (9 December 2026).
    var PUZZLE_RECORDS = { queens: 1, hashi: 1, tango: 1, zip: 1, guards: 1, nonogram: 1, sudoku: 1, patches: 1, fuse: 1, unshackle: 1 };
    var PUZZLE_DIFF = { easy: 0, medium: 1, hard: 2 };
    function fmtTime(ms) {
        var s = Math.max(1, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = String(s % 60).padStart(2, '0');
        return h ? h + ':' + String(m).padStart(2, '0') + ':' + sec : m + ':' + sec;
    }
    function boardLabel(gameId, n) {
        if (gameId === 'fuse' || !n) return '';                                    // Sumbreak: the difficulty picks the board
        return gameId === 'unshackle' ? t('recPieces').replace('{n}', n) : n + '×' + n;   // Unshackle: pieces, not a grid
    }
    function puzzleRecord(g) {
        var times = (rdLocal('puzzleGames:solves:' + g.id) || {}).best || {}, best = {};
        Object.keys(times).forEach(function (key) {
            // Sumbreak offered 3×3 and 4×4 until November 2026: those times count towards their difficulty.
            var b = g.id === 'fuse' ? key.replace(/^[^:]*/, '0x0') : key;
            if (times[key] > 0) best[b] = Math.min(times[key], best[b] || Infinity);
        });
        function size(b) { return parseInt(b, 10) || 0; }
        var cells = Object.keys(best).filter(function (b) { return PUZZLE_DIFF[b.split(':')[1]] != null; })
            .sort(function (a, b) { return size(a) - size(b); })
            .map(function (b) { return { row: boardLabel(g.id, size(b)), col: PUZZLE_DIFF[b.split(':')[1]], v: fmtTime(best[b]) }; });
        return cells.length ? [recTable(null, puzzleCols(), cells)] : [];
    }
    function collectRecords() {
        var P = 'arcadeGames', blocks = [];
        GAMES.forEach(function (g) {
            var groups = PUZZLE_RECORDS[g.id] ? puzzleRecord(g)
                : (g.id === 'beam') ? beamGroups(P)
                : (g.id === 'rune-stones') ? runeGroups(P)
                : scoreGroups(P, g);
            if (groups.length) blocks.push({ game: g, puzzle: !!PUZZLE_RECORDS[g.id], groups: groups });
        });
        return blocks;
    }

    // Close an overlay with a short fade/sink instead of a hard cut. The real overlay
    // is removed at once, exactly as before (isConnected checks, Esc/Tab stacking, the
    // scroll lock and tests all see it gone immediately). What fades out is a copy: no
    // listeners, inert, hidden from assistive tech, without ids / data-* hooks or the
    // .wip-gate class. It stays under <body> to inherit the live dialog's styles.
    function dismissOverlay(ov) {
        if (!ov || !ov.isConnected) return;
        var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduce) { ov.remove(); return; }
        var ghost = ov.cloneNode(true);
        var cardStyle = getComputedStyle(ov.firstElementChild);
        ghost.style.setProperty('--exit-opacity', getComputedStyle(ov).opacity);
        ghost.style.setProperty('--exit-card-opacity', cardStyle.opacity);
        ghost.style.setProperty('--exit-card-transform', cardStyle.transform);
        var from = ov.querySelectorAll('*'), to = ghost.querySelectorAll('*'), scrolled = [];
        for (var i = 0; i < from.length; i++) {
            if (from[i].tagName === 'SELECT' && !from[i].multiple) to[i].selectedIndex = from[i].selectedIndex;
            if (from[i].tagName === 'OPTION' && from[i].closest('select[multiple]')) to[i].selected = from[i].selected;
            if (from[i].scrollTop || from[i].scrollLeft) scrolled.push([to[i], from[i].scrollTop, from[i].scrollLeft]);
        }
        [ghost].concat(Array.prototype.slice.call(to)).forEach(function (el) {
            Array.prototype.slice.call(el.attributes).forEach(function (a) {
                if (a.name === 'id' || a.name.indexOf('data-') === 0) el.removeAttribute(a.name);
            });
        });
        ghost.classList.remove('wip-gate'); ghost.classList.add('wip-gate-exiting');
        ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
        ov.remove();
        document.body.appendChild(ghost);
        scrolled.forEach(function (p) { p[0].scrollTop = p[1]; p[0].scrollLeft = p[2]; });
        var gone = false;
        function done() { if (gone) return; gone = true; ghost.remove(); }
        ghost.addEventListener('animationend', function (e) { if (e.target === ghost) done(); });
        setTimeout(done, 400);                          // in case animationend never comes
    }

    function trapTab(container, e) {
        if (e.key !== 'Tab' || e.defaultPrevented) return;
        var items = Array.prototype.filter.call(container.querySelectorAll('button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'), function (el) {
            return !el.matches(':disabled') && !el.closest('[inert]') && el.getClientRects().length;
        });
        var active = document.activeElement, first = items[0], last = items[items.length - 1];
        if (active === container || !container.contains(active)) {
            e.preventDefault();
            if (first) (e.shiftKey ? last : first).focus();
        } else if (!first) {
            e.preventDefault();
        } else if (e.shiftKey ? active === first : active === last) {
            e.preventDefault(); (e.shiftKey ? last : first).focus();
        }
    }
    function focusContainer(container) {
        container.tabIndex = -1;
        container.focus({ preventScroll: true });
    }

    // The one dialog behaviour every launcher overlay shares (feature modules get it
    // through openModal). Wraps `card` in a dimmed .wip-gate overlay and gives it:
    //   - Esc closes the topmost dialog only (dialogs can stack: menu → modal → confirm)
    //   - Tab stays inside the topmost dialog
    //   - a click on the backdrop closes it
    //   - one Back-button step closes it (overlayOpened / overlayClosed)
    //   - closing fades out (dismissOverlay) and hands focus back to whatever had it
    //     before, e.g. the menu entry or game card that opened it
    // opts: focus()        overrides the default of focusing the card
    //       onClose()      also settable later as dialog.onClose
    // Returns { ov, card, close, onClose }. Code holding only the overlay element can
    // close it with ov.dispatchEvent(new Event('gamebox-dialog-close')).
    function openDialog(card, opts) {
        opts = opts || {};
        var ov = document.createElement('div');
        ov.className = 'wip-gate';
        card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
        ov.appendChild(card);
        var opener = document.activeElement;
        var dialog = { ov: ov, card: card, close: close, onClose: opts.onClose || null };
        function topmost() { var all = document.querySelectorAll('.wip-gate'); return all[all.length - 1] === ov; }
        function onKey(e) {
            if (!topmost()) return;                    // a dialog stacked on top handles its own keys
            if (e.key === 'Escape') { close(); return; }
            trapTab(card, e);
        }
        function close(options) {
            if (!ov.isConnected) return;
            var hadFocus = ov.contains(document.activeElement) || document.activeElement === document.body;
            if (options && options.immediate) ov.remove();
            else dismissOverlay(ov);
            document.removeEventListener('keydown', onKey);
            overlayClosed(close);
            if (dialog.onClose) dialog.onClose();
            if (hadFocus && opener && opener.isConnected && opener !== document.body && !opener.closest('[inert], [aria-hidden="true"]')) opener.focus({ preventScroll: true });
        }
        ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
        // Feature modules that only hold the element close it properly through this.
        ov.addEventListener('gamebox-dialog-close', close);
        document.addEventListener('keydown', onKey);
        document.body.insertBefore(ov, document.querySelector('.wip-gate-exiting'));
        overlayOpened(close);
        if (opts.focus) opts.focus();
        else focusContainer(card);
        return dialog;
    }

    // The two-button confirm card (WIP gate, feedback composer, claim prompt):
    // `parts` above a [stay | go] row. Returns { card, stay, go }.
    function confirmCard(parts, stayText, goText) {
        var card = document.createElement('div'); card.className = 'wip-gate-card';
        parts.forEach(function (el) { card.appendChild(el); });
        var actions = document.createElement('div'); actions.className = 'wip-gate-actions';
        var stay = document.createElement('button'); stay.type = 'button'; stay.className = 'wip-gate-btn stay'; stay.textContent = stayText;
        var go = document.createElement('button'); go.type = 'button'; go.className = 'wip-gate-btn go'; go.textContent = goText;
        actions.appendChild(stay); actions.appendChild(go); card.appendChild(actions);
        return { card: card, stay: stay, go: go };
    }
    function textEl(tag, className, text) {
        var el = document.createElement(tag); el.className = className; el.textContent = text; return el;
    }

    // Titled modal (records, my feedback, birthday settings).
    // Menu entries open it on top of the still-open drawer, and closing it lands back
    // in the menu (focus returns to the entry). Returns { ov, card, body, close, onClose }.
    function openModal(titleText, opts) {
        var card = document.createElement('div'); card.className = 'modal-card' + (opts && opts.tall ? ' modal-card-tall' : '') + (opts && opts.wide ? ' modal-card-wide' : '') + (opts && opts.form ? ' form-card' : '');
        card.setAttribute('aria-label', titleText);
        var head = document.createElement('div'); head.className = 'modal-head';
        var x = document.createElement('button'); x.type = 'button'; x.className = 'drawer-close'; x.setAttribute('aria-label', t('close'));
        x.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
        head.appendChild(textEl('span', 'modal-title', titleText)); head.appendChild(x);
        var body = document.createElement('div'); body.className = 'modal-body';
        card.appendChild(head); card.appendChild(body);
        var modal = openDialog(card);
        modal.body = body;
        x.addEventListener('click', modal.close);
        return modal;
    }

    function gameHeading(game) {
        var nm = document.createElement('div'); nm.className = 'rec-game-name';
        var ic = document.createElement('span'); ic.className = 'rec-game-icon'; ic.innerHTML = iconSvg(game.icon);
        nm.appendChild(ic); nm.appendChild(document.createTextNode(gameName(game.id)));
        return nm;
    }
    function gameBlock(game) {
        var block = document.createElement('div'); block.className = 'rec-game'; block.style.setProperty('--game-color', game.color);
        block.appendChild(gameHeading(game));
        return block;
    }
    function headRow(row, cols) { cols.forEach(function (c) { var th = textEl('th', '', c); th.scope = 'col'; row.appendChild(th); }); }
    function valueRow(row, label, cells) {
        var th = textEl('th', 'rec-label', label); th.scope = 'row'; row.appendChild(th);
        cells.forEach(function (v) { row.insertCell().textContent = v == null ? '' : v; });
    }
    // A group with columns of its own (Beam's ranks).
    function recordTable(grp) {
        var table = document.createElement('table'), head = table.createTHead().insertRow(), body = table.createTBody();
        table.className = 'rec-table';
        head.insertCell().textContent = grp.title ? t(grp.title) : '';
        headRow(head, grp.cols);
        grp.rows.forEach(function (r) { valueRow(body.insertRow(), r.k, r.cells); });
        return table;
    }
    // A long list: name and value pairs, several to a row.
    function recordPairs(grp) {
        var list = document.createElement('div'); list.className = 'rec-pairs'; list.style.setProperty('--across', grp.across);
        grp.lines.forEach(function (ln) {
            var pair = document.createElement('div'); pair.className = 'rec-line' + (ln.first ? ' first' : '');
            pair.appendChild(textEl('span', 'k', ln.k)); pair.appendChild(textEl('span', 'v', ln.v)); list.appendChild(pair);
        });
        return list;
    }
    // Every record on one page: a table for the puzzles and one for the rest, side by side where
    // there is room. The difficulties are named once, at the top of each; what doesn't fit
    // those columns gets the table's width under its game's name.
    function recordBlocks() {
        var records = collectRecords(), sheet = document.createElement('div');
        sheet.className = 'rec-sheet';
        [['tag_puzzle', true, puzzleCols()], ['recordsOther', false, diffCols()]].forEach(function (part) {
            var games = records.filter(function (b) { return b.puzzle === part[1]; }), cols = part[2];
            if (!games.length) return;
            function shared(grp) { return !!grp.cols && grp.cols.join() === cols.join(); }
            // The games the columns fit come first, right under their names.
            games = games.filter(function (b) { return b.groups.some(shared); }).concat(games.filter(function (b) { return !b.groups.some(shared); }));
            var table = document.createElement('table'), head = table.createTHead().insertRow(), corner = head.insertCell();
            table.className = 'rec-table rec-part'; corner.colSpan = 2; corner.textContent = t(part[0]);
            headRow(head, games.some(function (b) { return b.groups.some(shared); }) ? cols : cols.map(function () { return ''; }));
            games.forEach(function (b) {
                var body = table.createTBody(), name = document.createElement('th'), own = b.groups.filter(function (grp) { return grp.across || grp.cols && !shared(grp); });
                body.className = 'rec-game'; body.style.setProperty('--game-color', b.game.color);
                name.scope = 'rowgroup'; name.appendChild(gameHeading(b.game));
                if (own.length) {
                    name.colSpan = 5; body.insertRow().appendChild(name);
                    var cell = body.insertRow().insertCell(); cell.colSpan = 5; cell.className = 'rec-wide';
                    own.forEach(function (grp) {
                        if (grp.across && grp.title) cell.appendChild(textEl('div', 'rec-title', t(grp.title)));
                        cell.appendChild(grp.across ? recordPairs(grp) : recordTable(grp));
                    });
                }
                b.groups.forEach(function (grp) {
                    if (own.indexOf(grp) !== -1) return;
                    if (grp.title) { var title = body.insertRow().insertCell(); title.colSpan = 4; title.className = 'rec-title'; title.textContent = t(grp.title); }
                    if (grp.cols) grp.rows.forEach(function (r) { valueRow(body.insertRow(), r.k, r.cells); });
                    else grp.lines.forEach(function (ln) { var row = body.insertRow(); valueRow(row, ln.k, [ln.v]); row.lastChild.colSpan = 3; row.lastChild.className = 'rec-lone'; });
                });
                if (!own.length) { name.rowSpan = body.rows.length; body.rows[0].insertBefore(name, body.rows[0].firstChild); }
            });
            sheet.appendChild(table);
        });
        return records.length ? [sheet] : [];
    }
    // Every game with achievements, earned or not, in the catalogue's order.
    function achievementBlocks() {
        var A = window.GameBoxAchievements, ids = A.games();
        return GAMES.filter(function (g) { return !g.wip && ids.indexOf(g.id) !== -1; }).map(function (game) {
            var g = gameBlock(game);
            g.classList.add('ach-game');
            g.firstChild.appendChild(textEl('span', 'ach-count', A.count(game.id)));
            g.appendChild(A.view(game.id));
            return g;
        });
    }
    // "Records & achievements": two tabs. It opens on the records, or on the achievements for someone
    // who has only those.
    function showRecords() {
        var m = openModal(t('myRecords'), { tall: true, wide: true }), tabs = document.createElement('div'), A = window.GameBoxAchievements, latest = A.latest();
        tabs.className = 'rec-tabs';
        var views = [['recordsTab', recordBlocks], ['achievementsTab', achievementBlocks]].map(function (v, i) {
            var b = document.createElement('button'); b.type = 'button'; b.className = 'rec-tab';
            if (i && latest) {
                var badge = document.createElement('img'); badge.className = 'rec-tab-badge'; badge.src = A.badge(latest.game, latest.id); badge.alt = ''; b.appendChild(badge);
            }
            b.appendChild(textEl('span', '', t(v[0])));
            if (i) b.appendChild(textEl('span', 'rec-tab-count', A.count()));
            b.addEventListener('click', function () { show(i, true); });
            tabs.appendChild(b);
            return { button: b, blocks: v[1] };
        });
        var on = -1;
        function show(n, moving) {
            if (n === on) return;
            on = n;
            views.forEach(function (v, i) { v.button.setAttribute('aria-pressed', String(i === n)); });
            tabs.classList.toggle('second', n === 1);
            m.body.replaceChildren.apply(m.body, views[n].blocks());
            if (!m.body.firstChild) m.body.appendChild(textEl('p', 'records-empty', t('recordsEmpty')));
            m.body.scrollTop = 0;
            // The new page comes in from its own tab's side, in time with the tabs' highlight.
            if (!moving || !m.body.animate || (reducedMotion && reducedMotion.matches)) return;
            Array.from(m.body.children).forEach(function (el) {
                el.animate([{ opacity: 0, transform: 'translateX(' + (n ? 16 : -16) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
            });
        }
        show(latest && !collectRecords().length ? 1 : 0);
        m.card.insertBefore(tabs, m.body);
    }


    // --- Back button closes overlays ---------------------------------------------
    // While the menu or any dialog is open, one extra history entry sits on top of the
    // homepage. Back (Android button, browser ←, edge swipe) pops it and closes the
    // topmost overlay instead of leaving GameBox. Closing from the UI removes the entry
    // again, so the history never collects dead steps. Dialogs opened from the menu
    // stack above the drawer and share the current overlay entry.
    // Only in the top window: framed copies (test harnesses run several side by side)
    // share one joint history, where one frame's Back would close another's overlay.
    var overlayHistory = (function () { try { return window.top === window; } catch (e) { return false; } })();
    var overlays = [], overlayBackTimer = null, overlayClosingFromBack = false, overlayPoppingSelf = false, overlayLeavingTo = null;
    function ownsHistory() { return overlayHistory && !!(history.state && history.state.gameboxOverlay); }
    function pushOverlayState() { if (!overlayHistory) return; try { history.pushState({ gameboxOverlay: true }, ''); } catch (e) { /* ignore */ } }
    function overlayOpened(closeFn) {
        overlays.push(closeFn);
        clearTimeout(overlayBackTimer); overlayBackTimer = null;
        if (!ownsHistory()) pushOverlayState();
    }
    function overlayClosed(closeFn) {
        var i = overlays.lastIndexOf(closeFn); if (i < 0) return;
        overlays.splice(i, 1);
        if (overlays.length || overlayClosingFromBack) return;
        clearTimeout(overlayBackTimer);
        overlayBackTimer = setTimeout(function () {
            overlayBackTimer = null;
            if (!overlays.length && ownsHistory()) { overlayPoppingSelf = true; history.back(); }
        }, 0);
    }
    function onOverlayPopState() {
        if (overlayPoppingSelf) {                    // our own cleanup step landing
            overlayPoppingSelf = false;
            if (overlayLeavingTo) { var href = overlayLeavingTo; overlayLeavingTo = null; location.href = href; return; }
            if (overlays.length && !ownsHistory()) pushOverlayState();   // something opened meanwhile
            return;
        }
        if (ownsHistory() || !overlays.length) return;
        overlayClosingFromBack = true;
        try { overlays[overlays.length - 1](); } finally { overlayClosingFromBack = false; }
        if (overlays.length) pushOverlayState();     // stacked dialogs: one Back per layer
    }
    // Leaving the page from inside an overlay (a game link in an announcement, the WIP
    // gate's button): take the overlay's entry away first, so Back from the game lands on
    // the plain homepage rather than on a stale "overlay" step. Not with location.replace():
    // Chrome then drops this page from memory, and Back has to load it again.
    function leaveTo(href) {
        if (!ownsHistory()) { location.href = href; return; }
        clearTimeout(overlayBackTimer); overlayBackTimer = null;
        overlayLeavingTo = href;
        if (!overlayPoppingSelf) { overlayPoppingSelf = true; history.back(); }
    }
    function onOverlayLinkClick(ev) {
        if (!overlays.length || ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        var a = ev.target.closest && ev.target.closest('a[href]');
        if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
        if (!a.closest('.wip-gate, #drawer, .news, .game-preview')) return;
        var url = new URL(a.href, location.href);
        if (url.origin !== location.origin) return;
        ev.preventDefault();
        var preview = GAMES.some(function (game) { return game.wip && new URL(game.href, location.href).pathname === url.pathname; });
        if (preview && accessState() !== 'allowed') requestWipAccess(url.href);
        else leaveTo(url.href);
    }

    // --- Drawer open/close -------------------------------------------------------
    // Closed, the drawer is inert even while its CSS exit animation runs.
    // Open, focus moves in and Tab is kept inside; closing hands focus back to the
    // ☰ button (only when focus was in the drawer, so a tap elsewhere isn't hijacked).
    var drawerHideTimer = null, drawerEnterTimer = null, drawerReturnFocus = null;
    function drawerEls() {
        return { d: document.getElementById('drawer'), s: document.getElementById('drawer-scrim'), b: document.getElementById('menu-btn') };
    }
    function isDrawerOpen() { var d = document.getElementById('drawer'); return !!(d && d.classList.contains('open')); }
    function openDrawer(opts) {
        var e = drawerEls(); if (!e.d || !e.s) return;
        clearTimeout(drawerHideTimer);           // a quick close→open must not re-hide the scrim
        var wasOpen = e.d.classList.contains('open');
        e.s.hidden = false;
        e.d.style.transform = ''; e.s.style.opacity = '';
        e.d.classList.remove('dragging'); e.s.classList.remove('dragging');
        var fromDrag = !!(opts && opts.fromDrag);
        if (!wasOpen) drawerReturnFocus = document.activeElement;
        // The scrim was display:none a moment ago. Make the browser lay it out at
        // opacity 0 first, or the fade has no starting point and the tint snaps on.
        void e.s.offsetWidth;
        if (!wasOpen && !fromDrag) {
            // Tap-opened: let the contents trail the panel in (css .entering).
            e.d.classList.add('entering');
            clearTimeout(drawerEnterTimer);
            drawerEnterTimer = setTimeout(function () { e.d.classList.remove('entering'); }, 600);
        }
        e.s.classList.add('show'); e.d.classList.add('open');
        e.d.inert = false;
        e.d.setAttribute('aria-hidden', 'false');
        // Keyboard / button users get focus inside; a swipe doesn't pop a focus ring.
        if (!wasOpen && !fromDrag) focusContainer(e.d);
        if (!wasOpen) overlayOpened(closeDrawer);
        document.documentElement.classList.add('drawer-lock');
        if (e.b) e.b.setAttribute('aria-expanded', 'true');
    }
    function closeDrawer() {
        var e = drawerEls(); if (!e.d || !e.s) return;
        var focusInside = e.d.contains(document.activeElement);
        overlayClosed(closeDrawer);
        e.d.classList.remove('open', 'dragging'); e.s.classList.remove('show', 'dragging');
        e.d.style.transform = ''; e.s.style.opacity = '';
        document.documentElement.classList.remove('drawer-lock');
        e.d.inert = true;
        e.d.setAttribute('aria-hidden', 'true');
        if (e.b) e.b.setAttribute('aria-expanded', 'false');
        clearTimeout(drawerHideTimer);
        drawerHideTimer = setTimeout(function () {
            if (!isDrawerOpen()) { e.s.hidden = true; e.d.classList.remove('entering'); clearTimeout(drawerEnterTimer); }
        }, 240);
        if (focusInside) {
            var back = (drawerReturnFocus && drawerReturnFocus.isConnected && drawerReturnFocus !== document.body) ? drawerReturnFocus : e.b;
            if (back) back.focus({ preventScroll: true });
        }
        drawerReturnFocus = null;
    }

    // Touch: swipe right anywhere on the page to pull the menu out, swipe left on the
    // open menu (or its scrim) to push it back. The drawer follows the finger, and on
    // release it settles open/closed by distance travelled or flick speed. Gestures that
    // start on a form field, a modal, or a horizontally scrollable strip are left alone,
    // and a mostly-vertical move is just a scroll.
    function bindDrawerSwipe() {
        // Bound unconditionally: touch events never fire without touch, and checking for
        // touch support once at load would miss DevTools device mode or a touch laptop.
        var e = drawerEls(); if (!e.d || !e.s) return;
        var LOCK = 10, OPEN_FRACTION = 0.35, FLICK = 0.4;   // px, share of width, px/ms
        var g = null;                                        // the active gesture
        function width() { return e.d.getBoundingClientRect().width || 320; }
        function scrollsSideways(el) {
            for (; el && el !== document.body; el = el.parentElement) {
                if (el.scrollWidth > el.clientWidth + 1) {
                    var ox = getComputedStyle(el).overflowX;
                    if (ox === 'auto' || ox === 'scroll') return true;
                }
            }
            return false;
        }
        function ignore(target) {
            if (!target || !target.closest) return true;
            if (target.closest('input, textarea, select, [contenteditable="true"], .wip-gate, [data-no-swipe]')) return true;
            return document.querySelector('.wip-gate') !== null || scrollsSideways(target);
        }
        function paint(offset) {                       // offset: 0 = fully open, -w = closed
            var w = g.w, x = Math.max(-w, Math.min(0, offset));
            e.d.style.transform = 'translateX(' + x + 'px)';
            e.s.style.opacity = String(1 + x / w);
        }
        document.addEventListener('touchstart', function (ev) {
            g = null;
            if (ev.touches.length !== 1) return;
            var open = isDrawerOpen();
            if (!open && ignore(ev.target)) return;
            if (open && !(e.d.contains(ev.target) || ev.target === e.s)) return;
            if (open && e.d.contains(ev.target) && ev.target.closest('input, textarea, select, [data-no-swipe]')) return;
            var t0 = ev.touches[0];
            g = { open: open, x0: t0.clientX, y0: t0.clientY, lastX: t0.clientX, lastT: ev.timeStamp, v: 0, locked: false, w: width() };
        }, { passive: true });
        document.addEventListener('touchmove', function (ev) {
            if (!g) return;
            if (ev.touches.length !== 1) { end(ev); return; }   // a second finger: settle and stop
            var t1 = ev.touches[0], dx = t1.clientX - g.x0, dy = t1.clientY - g.y0;
            if (!g.locked) {
                if (Math.abs(dx) < LOCK && Math.abs(dy) < LOCK) return;
                // Vertical-ish, or pushing the wrong way: hand it back to the browser.
                if (Math.abs(dx) < Math.abs(dy) * 1.2 || (g.open ? dx > 0 : dx < 0)) { g = null; return; }
                g.locked = true; g.x0 = t1.clientX;          // start tracking from here: no jump
                dx = 0;
                e.s.hidden = false; clearTimeout(drawerHideTimer);
                e.d.classList.add('dragging'); e.s.classList.add('dragging', 'show');
            }
            if (ev.cancelable) ev.preventDefault();          // no page scroll / back-swipe while dragging
            var dt = Math.max(1, ev.timeStamp - g.lastT);
            g.v = 0.8 * ((t1.clientX - g.lastX) / dt) + 0.2 * g.v;
            g.lastX = t1.clientX; g.lastT = ev.timeStamp;
            paint(g.open ? dx : dx - g.w);
        }, { passive: false });
        function end(ev) {
            if (!g) return;
            var was = g; g = null;
            if (!was.locked) return;
            if (ev && ev.timeStamp - was.lastT > 120) was.v = 0;   // finger stopped before lifting: not a flick
            var x = parseFloat((e.d.style.transform.match(/-?[\d.]+/) || [was.open ? 0 : -was.w])[0]);
            var shown = 1 + x / was.w;                       // 0 closed … 1 open
            var open = was.v > FLICK ? true : was.v < -FLICK ? false : (was.open ? shown > 1 - OPEN_FRACTION : shown > OPEN_FRACTION);
            e.d.classList.remove('dragging'); e.s.classList.remove('dragging');
            e.d.style.transform = ''; e.s.style.opacity = '';
            if (open) openDrawer({ fromDrag: true }); else closeDrawer();
        }
        document.addEventListener('touchend', end, { passive: true });
        document.addEventListener('touchcancel', end, { passive: true });
    }

    // Wait for the async Firebase layer to report in, then run cb with ArcadeNet (or a
    // stub). Always fires — net.js dispatches arcade-net-ready even when it fails.
    function whenNet(cb) {
        if (window.ArcadeNet) { cb(window.ArcadeNet); return; }
        window.addEventListener('arcade-net-ready', function once() {
            window.removeEventListener('arcade-net-ready', once); cb(window.ArcadeNet);
        }, { once: true });
    }

    // "Claim this device's scores?" prompt, offered by CloudSync at sign-in. `offer`
    // is { games: [displayId], claim: fn }: the games the account doesn't have yet but
    // this device does. We list them (scrollable if many) and move them all on accept.
    // Each sign-in makes its own offer; observeAccount closes one the account has outlived.
    var claimDialog = null;
    function gameName(id) { var n = t(id + '_name'); return (n === id + '_name') ? id : n; }
    function showClaimPrompt(offer) {
        if (claimDialog || !offer || !offer.games || !offer.games.length) return;
        var list = document.createElement('ul'); list.className = 'wip-gate-list';
        offer.games.forEach(function (id) { list.appendChild(textEl('li', '', gameName(id))); });
        var note = document.createElement('ul'); note.className = 'wip-gate-note';
        [t('claimNote1'), t('claimNote2')].forEach(function (line) { note.appendChild(textEl('li', '', line)); });
        var c = confirmCard([textEl('p', 'wip-gate-msg', t('claimTitle')), list, note], t('claimNo'), t('claimYes'));
        var dialog = claimDialog = openDialog(c.card, { focus: function () { c.go.focus(); }, onClose: function () { claimDialog = null; } });
        c.stay.addEventListener('click', dialog.close);
        c.go.addEventListener('click', function () { try { offer.claim(); } catch (e) { /* ignore */ } dialog.close(); });
    }

    function clearLoginAttempt() {
        if (!loginAttempt) return;
        clearTimeout(loginAttempt.timer);
        document.removeEventListener('visibilitychange', loginAttempt.watch);
        loginAttempt = null;
    }
    function startGoogleSignIn(N) {
        if (loginAttempt) return;
        loginMessage = '';
        var attempt = { timer: null, watch: null };
        loginAttempt = attempt;
        function finish(error) {
            if (loginAttempt !== attempt) return;
            clearLoginAttempt();
            if (error) {
                var code = error.code;
                loginMessage = code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' ? 'signInCancelled' : code === 'auth/popup-blocked' ? 'signInBlocked' : 'signInError';
            }
            renderAccount(accountUser);
        }
        // Give the result a full minute in the foreground. Time spent choosing a
        // Google account or completing MFA in another window must not expire it.
        attempt.watch = function () {
            clearTimeout(attempt.timer);
            if (document.visibilityState === 'hidden') return;
            attempt.timer = setTimeout(function () {
                if (loginAttempt !== attempt) return;
                clearLoginAttempt(); loginMessage = 'signInWaiting';
                renderAccount(accountUser);
            }, 60000);
        };
        document.addEventListener('visibilitychange', attempt.watch);
        attempt.watch(); renderAccount(accountUser);
        // Keep the SDK call in the user's click handler, preserving popup activation.
        try { Promise.resolve(N.signInGoogle()).then(function () { finish(); }, finish); }
        catch (error) { finish(error); }
    }

    // An account's picture is the first character of its nickname, or else of its Google name.
    // The Google picture stays out: people did not choose it for this site.
    function initial(user) { return Array.from((user.name || user.email || '?').trim())[0].toUpperCase(); }
    // The colour behind it, from the account's profile (css/launcher.css has the colours); this
    // device remembers it so the next visit starts with it. Blue until one is chosen.
    var FACE_KEY = 'gamebox:face';
    function paintFace(user, chosen) {
        var signedIn = !!(user && !user.anon), kept = null;
        try {
            if (chosen !== undefined && signedIn) {
                if (chosen) localStorage.setItem(FACE_KEY, JSON.stringify({ uid: user.uid, id: chosen })); else localStorage.removeItem(FACE_KEY);
            }
            kept = JSON.parse(localStorage.getItem(FACE_KEY));
            if (kept && !(signedIn && kept.uid === user.uid)) { localStorage.removeItem(FACE_KEY); kept = null; }
        } catch (_) { kept = chosen && signedIn ? { id: chosen } : null; }
        if (kept) document.documentElement.dataset.face = kept.id; else delete document.documentElement.dataset.face;
    }

    // Account control: hidden when cloud is unavailable; "Sign in" (Google) when signed
    // out; initial + name + "Sign out" when signed in with a real account.
    function renderAccount(user) {
        var el = document.getElementById('account'); if (!el) return;
        var hadFocus = el.contains(document.activeElement);   // rebuilt below: don't drop focus to <body>
        var N = window.ArcadeAuth || window.ArcadeNet;
        if (N && !N.ok) authFailed = true;
        el.hidden = false;
        el.innerHTML = '';
        el.setAttribute('aria-busy', user === undefined && !authFailed ? 'true' : 'false');
        if (user === undefined || authFailed) {
            var status = document.createElement('span'); status.className = 'account-name'; status.setAttribute('role', 'status');
            status.textContent = t(authFailed ? 'accountError' : 'accountLoading'); el.appendChild(status);
        } else if (user && !user.anon) {
            var face = textEl('span', 'account-avatar', initial(user)); face.setAttribute('aria-hidden', 'true'); el.appendChild(face);
            var name = document.createElement('span');
            name.className = 'account-name';
            name.textContent = user.name || t('account');
            el.appendChild(name);
            var out = document.createElement('button');
            out.type = 'button'; out.className = 'account-btn account-signout';
            out.textContent = t('signOut');
            out.addEventListener('click', function () { N.signOut(); });
            el.appendChild(out);
        } else {
            var inBtn = document.createElement('button');
            inBtn.type = 'button'; inBtn.className = 'account-btn primary';
            inBtn.textContent = t(loginAttempt ? 'signingIn' : 'signIn');
            inBtn.disabled = !!loginAttempt;
            inBtn.addEventListener('click', function () {
                startGoogleSignIn(N);
            });
            el.appendChild(inBtn);
            if (loginMessage) {
                var message = document.createElement('span'); message.className = 'account-message'; message.setAttribute('role', 'status');
                message.textContent = t(loginMessage); el.appendChild(message);
                if (loginMessage === 'signInWaiting') {
                    var reload = document.createElement('button'); reload.type = 'button'; reload.className = 'account-btn';
                    reload.textContent = t('reloadAccount'); reload.addEventListener('click', function () { location.reload(); }); el.appendChild(reload);
                }
            }
        }
        if (hadFocus) { var again = el.querySelector('button:not(:disabled)'); (again || document.getElementById('drawer-close') || document.body).focus({ preventScroll: true }); }
        // The header account shortcut shows the initial when signed in; index.html paints the
        // last one before Firebase restores the session.
        var av = document.getElementById('menu-avatar');
        if (av && (user !== undefined || authFailed)) {
            av.hidden = !!authFailed || !user || !!user.anon;
            av.textContent = av.hidden ? '' : initial(user);
            paintFace(av.hidden ? null : user);
        }
        paintHeaderAccount(user);
        paintAdmin();
    }

    // Header account shortcut: "Sign in" starts Google sign-in straight away; once
    // signed in it shows the initial and opens the menu, where Sign out is.
    // Hidden while the session is still restoring (unless a name is remembered)
    // and when the cloud is unavailable.
    function paintHeaderAccount(user) {
        var btn = document.getElementById('header-account'); if (!btn) return;
        var av = document.getElementById('menu-avatar');
        var ico = btn.querySelector('.header-account-ico');
        var label = document.getElementById('header-account-label');
        if (authFailed) { btn.hidden = true; return; }
        if (user === undefined) { btn.hidden = !av || av.hidden; return; }
        var signedIn = !!(user && !user.anon);
        var text = signedIn ? (user.name || t('account')) : t(loginAttempt ? 'signingIn' : 'signIn');
        btn.hidden = false;
        btn.disabled = !signedIn && !!loginAttempt;
        btn.classList.toggle('signed-in', signedIn);
        if (ico) ico.toggleAttribute('hidden', !!(av && !av.hidden));   // an <svg> has no .hidden property
        label.textContent = text;
        btn.title = signedIn ? text : '';   // only the initial shows
        btn.setAttribute('aria-label', signedIn ? t('account') + ': ' + text : text);
    }

    function paintAdmin() {
        var section = document.getElementById('drawer-admin-section');
        if (section) section.hidden = !adminUnlock;
        MENU.forEach(function (item) {
            var el = item.admin && document.getElementById(item.id); if (el) el.hidden = !adminUnlock;
        });
    }
    function setRoles(admin, vip, state) {
        adminUnlock = admin; vipUnlock = vip; roleState = state; paintAdmin();
        if (state === 'ready' && !admin && devMode()) setDevMode(false);
        // Sign-out (net.signOut) may already have cleared the flag; repaint so its badge goes with it.
        paintDevMode();
        if (feedback && accountUser) feedback.setAdmin(admin, accountUser.uid);
        settleAccess();
    }
    function refreshRoles(force) {
        var N = window.ArcadeNet, user = accountUser, epoch = ++roleEpoch;
        roleClient = N;
        setRoles(false, false, 'loading');
        if (authFailed) { setRoles(false, false, 'error'); return; }
        if (!user || user.anon) { setRoles(false, false, accountUser === undefined ? 'loading' : 'ready'); return; }
        if (!N) return; // Firestore is still downloading; net-ready resumes this check.
        if (!N.ok || !N.isAdmin) { setRoles(false, false, 'error'); return; }
        N.isAdmin({ refresh: !!force }).then(function (ok) {
            if (epoch !== roleEpoch) return;
            if (!ok && N.isVip) {
                return N.isVip().then(function (vip) {
                    if (epoch === roleEpoch) setRoles(false, vip, 'ready');
                });
            }
            setRoles(!!ok, false, 'ready');
        }).catch(function () { if (epoch === roleEpoch) setRoles(false, false, 'error'); });
    }
    function observeAccount(N) {
        if (authObserved) return;
        if (!N || !N.ok || !N.onAuth) { authFailed = true; renderAccount(accountUser); settleAccess(); return; }
        authObserved = true;
        if (N.authState && N.authState() === 'error') authFailed = true;
        N.onAuth(function (user) {
            if (accountUser !== undefined && (accountUser && accountUser.uid) !== (user && user.uid)) {
                if (pendingAccess) pendingAccess.modal.close({ immediate: true });
                if (claimDialog) claimDialog.close({ immediate: true });
                document.querySelectorAll('.wip-gate-exiting').forEach(function (exit) { exit.remove(); });
            }
            // Clear the previous account's permissions synchronously, even for A→B→A.
            accountUser = user; authFailed = !!(N.authState && N.authState() === 'error');
            if (user && !user.anon) { clearLoginAttempt(); loginMessage = ''; }
            if (personalization) personalization.setUser(user);
            refreshRoles(); renderAccount(user);
        });
    }

    function renderAll() {
        if (activeSort === 'popular') loadPopular();
        renderChrome();
        renderFilter();
        renderSpotlight();
        renderGrid();
    }

    function setTag(tagId) {
        if (tagId === activeTag) return;
        animateHome(function () {
            activeTag = tagId;
            syncFilter();
            renderGrid();
        });
    }

    function setLang(next, after) {
        if (SUPPORTED.indexOf(next) === -1 || next === lang) return;
        animateHome(function () {
            lang = next;
            try { localStorage.setItem(LANG_KEY, JSON.stringify(lang)); } catch (e) { /* still applies to this page */ }
            renderAll();
            if (after) after();
        });
    }

    // ---------------------------------------------------------------
    // Boot
    // ---------------------------------------------------------------
    function boot() {
        // The page is longer in one language than in the other: the button stays under the finger.
        document.getElementById('footer-lang').addEventListener('click', function () {
            var button = this, top = button.getBoundingClientRect().top;
            setLang(button.dataset.lang, function () {
                refreshCards();
                window.scrollBy({ top: button.getBoundingClientRect().top - top, behavior: 'instant' });
            });
        });
        function refreshCards() { if (birthday) birthday.refreshLocale(); if (christmas) christmas.refreshLocale(); if (recap) recap.refreshLocale(); }
        // Back from a game can restore this page exactly as it was left (bfcache), with no
        // storage events for what changed meanwhile: catch up with the shared settings.
        window.addEventListener('pageshow', function (ev) {
            if (!ev.persisted) return;
            syncSound(); paintDevMode();
            if (activeSort === 'recent') renderGrid(); else renderRecent();
            try { setLang(JSON.parse(localStorage.getItem(LANG_KEY)), refreshCards); } catch (e) { /* keep the current language */ }
        });

        var menuBtn = document.getElementById('menu-btn'); if (menuBtn) menuBtn.addEventListener('click', function () { openDrawer(); });
        var recordsBtn = document.getElementById('header-records');
        if (recordsBtn) recordsBtn.addEventListener('click', function () { showRecords(); });
        var accountBtn = document.getElementById('header-account');
        if (accountBtn) accountBtn.addEventListener('click', function () {
            if (accountUser && !accountUser.anon) openDrawer();
            else if (accountUser !== undefined && !loginAttempt) startGoogleSignIn(window.ArcadeAuth || window.ArcadeNet);
        });
        var drawerClose = document.getElementById('drawer-close'); if (drawerClose) drawerClose.addEventListener('click', closeDrawer);
        var drawerScrim = document.getElementById('drawer-scrim'); if (drawerScrim) drawerScrim.addEventListener('click', closeDrawer);
        MENU.forEach(function (item) {
            var el = item.open && document.getElementById(item.id);
            if (el) el.addEventListener('click', item.open);
        });
        var soundBtn = document.getElementById('sound-btn'); if (soundBtn) soundBtn.addEventListener('click', function () { setMuted(!isMuted()); });
        document.addEventListener('keydown', function (ev) {
            if (!isDrawerOpen() || document.querySelector('.wip-gate, .recap-overlay')) return;
            if (ev.key === 'Escape') closeDrawer();
            else trapTab(document.getElementById('drawer'), ev);
        });
        bindDrawerSwipe();
        // A fresh load can land on a leftover overlay entry (reload with the menu open):
        // nothing is open now, so turn it back into a plain homepage entry.
        if (ownsHistory()) { try { history.replaceState(null, ''); } catch (e) { /* ignore */ } }
        if (overlayHistory) {
            window.addEventListener('popstate', onOverlayPopState);
            document.addEventListener('click', onOverlayLinkClick);
            // Back from a page opened from one: the browser shows this page as it was left, overlay and all.
            window.addEventListener('pageshow', function (event) { if (event.persisted) overlays.slice().reverse().forEach(function (close) { close(); }); });
        }
        window.addEventListener('storage', function (ev) { if (ev.key === MUTE_KEY) syncSound(); if (ev.key === DEV_MODE_KEY) paintDevMode(); });
        // Synced records may bring this account's recently played list from another device.
        if (window.CloudSync && window.CloudSync.onApplied) window.CloudSync.onApplied(function () { window.GameBoxBell.update(); renderAccount(accountUser); if (activeSort === 'recent') renderGrid(); else renderRecent(); });

        document.getElementById('game-sort').addEventListener('change', function (ev) {
            setSort(ev.target.value);
            if (activeSort === 'popular') loadPopular();
            syncFilter();
            animateHome(renderGrid);
        });
        var birthday = window.GameBoxBirthday && window.GameBoxBirthday.create({ getLocale: function () { return lang; } });
        var christmas = window.GameBoxChristmas && window.GameBoxChristmas.create({ getLocale: function () { return lang; } });
        var recap = window.GameBoxRecap && window.GameBoxRecap.create({ getLocale: function () { return lang; }, overlay: {
            opened: overlayOpened,
            // The recap has its own language switch: the home page follows it.
            closed: function (close) { overlayClosed(close); try { setLang(JSON.parse(localStorage.getItem(LANG_KEY)), refreshCards); } catch (e) { /* no storage */ } },
            leave: function () { if (personalization) personalization.show(); }      // its only link out: the birthday setting
        } });
        personalization = window.GameBoxBirthdaySettings && window.GameBoxBirthdaySettings.create({ getLocale: function () { return lang; }, openModal: openModal });
        notifications = window.GameBoxNotifications.create({ getLocale: function () { return lang; } });
        notifications.bind(document.getElementById('menu-btn'), 'menu', function (state) { return t('menu') + (state.unread ? ' · ' + notifications.describe(state) : ''); });
        feedback = window.GameBoxFeedback && window.GameBoxFeedback.create({ getLocale: function () { return lang; }, gameName: gameName, openModal: openModal, notifications: notifications });
        window.GameBoxBell.mount(document.querySelector('.header-actions'), { bell: document.getElementById('header-announcements'), opened: overlayOpened, closed: overlayClosed });
        // Auth can finish before Firestore and rooms. Subscribe to its small facade first.
        if (window.ArcadeAuth) observeAccount(window.ArcadeAuth);
        else window.addEventListener('arcade-auth-ready', function () { observeAccount(window.ArcadeAuth); }, { once: true });
        window.addEventListener('arcade-auth-error', function () { clearLoginAttempt(); loginMessage = ''; authFailed = true; roleEpoch++; setRoles(false, false, 'error'); renderAccount(accountUser); });
        whenNet(function (N) {
            if (!authObserved) observeAccount(window.ArcadeAuth || N);
            else if (roleClient !== N) refreshRoles();
            if (recap && N && N.ok) recap.connect(N);
            if (N && N.ok && N.onAuth) {
                N.onAuth(function (u) { notifications.setScope(u ? u.uid : null); if (birthday) birthday.setUser(u); if (recap) recap.setUser(u); if (personalization) personalization.setUser(u); if (feedback) feedback.setUser(u); });
                if (N.registerMember) N.onAuth(function (u) {
                    if (u && !u.anon) N.registerMember().catch(function (error) { console.warn('[GameBox] Member directory:', error); });
                });
                // A nickname saved here (or in another tab) renames the account everywhere at once;
                // the member directory follows with one write, only when the name really changed.
                window.addEventListener('arcade-name-change', function () {
                    var u = N.currentUser();
                    renderAccount(accountUser);
                    if (personalization) personalization.setUser(u);
                    if (u && !u.anon && N.registerMember) N.registerMember().catch(function (error) { console.warn('[GameBox] Member directory:', error); });
                });
                if (window.CloudSync && window.CloudSync.onProfile) {
                    window.CloudSync.onProfile(function (profile, uid) {
                        var u = N.currentUser();
                        if (u && u.uid === uid) {
                            notifications.setScope(u.uid);
                            if (birthday) birthday.update(u, profile);
                            if (recap) recap.update(u, profile);
                            // Administrators see only whether a birthday is set.
                            if (!u.anon && birthday && N.registerMember) N.registerMember({ birthday: !!window.GameBoxBirthday.normalizeBirthday(profile && profile.birthday) })
                                .catch(function (error) { console.warn('[GameBox] Member directory:', error); });
                            paintFace(u, window.GameBoxBirthdaySettings.face(profile));
                            if (personalization) { personalization.setUser(u); personalization.update(profile, uid); }
                            window.GameBoxBell.update(uid, profile);
                        }
                    });
                }
            }
        });
        // Offer to claim this device's guest scores into the account just signed in.
        if (window.CloudSync) window.CloudSync.onClaimOffer(showClaimPrompt);

        // The year recap links here for members who haven't set a birthday.
        if (location.hash === '#personalization' && personalization) {
            history.replaceState(history.state, '', location.pathname + location.search);
            personalization.show();
        }

        renderAll();
        // The page-load entrance (css: html.intro) plays once; afterwards a search,
        // tag or language re-render must not replay it on every keystroke.
        setTimeout(function () { document.documentElement.classList.remove('intro'); }, 1500);
    }

    // Build the page as soon as parsing finishes (readyState 'interactive'), not at
    // DOMContentLoaded, which also waits for the js/net/net.js module and its imports.
    // Nothing here needs it yet: auth and Firestore announce themselves later through
    // the arcade-auth-ready / arcade-net-ready events, which boot() listens for.
    if (document.readyState === 'loading') {
        document.addEventListener('readystatechange', function onReady() {
            if (document.readyState === 'loading') return;
            document.removeEventListener('readystatechange', onReady);
            boot();
        });
    } else {
        boot();
    }
})();
