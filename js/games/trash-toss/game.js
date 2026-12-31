/* Trash Toss: shared arcade lifecycle, staged settings and local turn presentation. */
(function () {
    'use strict';
    const AC = window.ArcadeCommon, R = window.TrashTossRules;
    const strings = {
        en: {
            ttLaunching: 'Releasing…', ttName: 'Trash Toss', ttOnline: 'Online duel', ttRoom: 'Online room', ttArena: 'Street arena · multi-level', ttParrot: 'the pet parrot',
            ttInputInterrupted: 'The gesture was interrupted. Hold and release to try again.',
            ttReceipt: 'Losing lottery receipt', ttBubbletea: 'Drained bubble tea', ttSnapback: 'Stepped-on snapback', ttCassette: 'Unspooled mixtape', ttSpraycan: 'Empty spray can', ttMic: 'Mic that lost the battle', ttVinyl: 'Scratched vinyl', ttDeck: 'Half a skateboard', ttBoombox: 'Dead boombox', ttSneaker: 'Sole-flapping sneaker', ttSettings: 'Game settings', ttMode: 'Mode', ttPractice: 'Practice', ttCpu: 'Vs CPU', ttLocal: 'Two players',
            ttMouseAim: 'Point to aim, hold to charge, let go to throw.', ttMouseIntro: 'Point the mouse to aim. Hold to charge, let go to throw.', ttMouseCharge: 'Let go to throw. Right-click to cancel.', ttTouchCharge: 'Slide off the button to cancel.', ttLetGoCancel: 'Let go to cancel', ttYourTurn: 'Your throw', ttTheirTurn: name => name + ' to throw', ttRoundTurn: (round, turn) => 'Round ' + round + ' · ' + turn,
            ttScene: 'Scene', ttOffice: 'Office · medium', ttLiving: 'Living room · short', ttPark: 'Park · medium', ttItem: 'Object', ttPaper: 'Scrunched memo', ttCan: 'Crushed soda can', ttBook: 'Outdated comic',
            ttBottle: 'Empty bottle', ttCup: 'Yesterday’s coffee cup', ttCarton: 'Empty cookie box', ttPeel: 'Banana peel', ttApple: 'Apple core',
            ttLaptop: 'Retired laptop', ttMouse: 'Striking mouse', ttFolder: 'Rejected folder', ttVoodoo: 'Boss curse doll', ttKeyboard: 'Keyless keyboard', ttBadge: 'Expired work badge', ttStapler: 'Jammed stapler', ttOvertime: 'Overtime alarm',
            ttSock: 'Lonely stinky sock', ttRemote: 'Broken remote', ttBlock: 'Foot-trap brick', ttDuck: 'Deflated rubber duck', ttPacifier: 'Spare pacifier', ttPlush: 'Unstitched dinosaur', ttSlipper: 'Flying slipper', ttRobot: 'Powerless robot',
            ttLeaf: 'Giant fallen leaf', ttFrisbee: 'Cracked frisbee', ttShuttlecock: 'Bald shuttlecock', ttDogbag: 'Tied pet bag', ttSeedbag: 'Pigeon snack bag', ttGnome: 'Retired garden gnome', ttHelmet: 'Cracked hard hat', ttBrick: 'Retired red brick',
            ttCurrentTrash: 'Current trash', ttClassLight: 'Light', ttClassNormal: 'Medium', ttClassHeavy: 'Heavy', ttClassLightShort: 'light', ttClassNormalShort: 'medium', ttClassHeavyShort: 'heavy', ttAcWind: (arrow, n) => arrow + ' A/C airflow ' + n,
            ttPreviousWind: value => 'Last throw: ' + value,
            ttConstruction: 'Construction · long', ttFanWind: (arrow, n) => arrow + ' Fan ' + n,
            ttScrewdriver: 'Screwdriver', ttScrew: 'Screw', ttWrench: 'Wrench', ttBento: 'Empty lunchbox', ttNotice: 'Site notice', ttBolt: 'Bolt', ttOffcut: 'Wood offcut', ttTape: 'Tape roll',
            ttCleaner: 'the cleaner', ttWorker: 'a worker', ttPlanks: 'the planks', ttWheelbarrow: 'the wheelbarrow',
            ttMother: 'Mom', ttBaby: 'the crawling baby',
            ttCleaning: n => n + '-point bin: cleaner on the way', ttCleaningWork: n => n + '-point bin: collecting trash', ttCleaned: n => n + '-point bin cleared; cleaner leaving',
            ttQaScore: 'Test points',
            ttQaComplete: 'Test: no basket, 0 points. No score is saved.', ttQaBasket: points => 'Test: basket, +' + points + ' points. No score is saved.',
            ttQaFreeComplete: 'Free-flight test complete. Bin collisions and scoring are off.',
            ttBasketAfterHit: base => 'Collision −5 · Basket +' + base,
            ttHitContinue: 'Collision −5. Still in flight — a basket can still score.',
            ttNearMiss: 'So close!', ttNext: label => 'Next: ' + label, ttWithClass: (label, windClass) => label + ' (' + windClass + ')',
            ttCalmWeather: 'Calm', ttBreezeWeather: 'Breeze', ttStrongWeather: 'Strong wind',
            ttHurricaneWeather: 'Hurricane!', ttAcMeltdownWeather: 'A/C meltdown!', ttFanMeltdownWeather: 'Runaway fan!', ttTornado: 'Tornado', ttWhirlwind: 'Indoor whirlwind',
            ttFlungBasket: points => 'Flung by the whirlwind… and in! +' + points, ttFlungMiss: 'Caught by the whirlwind and flung away.',
            ttEventHurricane: 'Hurricane incoming!', ttEventAcMeltdown: 'A/C meltdown!', ttEventFanMeltdown: 'Runaway fan!',
            ttEventHurricaneHint: 'Normal power blows off the field — only a gentle tap can ride it in.',
            ttEventTornado: 'Tornado on the field!', ttEventWhirlwind: 'Indoor whirlwind!', ttEventTornadoHint: 'Trash that flies into the funnel gets flung somewhere.',
            ttWeather: 'Weather and wind', ttWindLight: 'Light: wind pushes it far', ttWindNormal: 'Medium: some wind drift', ttWindHeavy: 'Heavy: wind barely moves it', ttDebris: n => n + (n === 1 ? ' piece' : ' pieces') + ' on the field',
            ttFiles: 'the files', ttUmbrella: 'the umbrella', ttBlocked: 'Blocked by earlier trash. Try a higher arc.',
            ttStrength: 'CPU strength', ttEasy: 'Easy', ttNormal: 'Normal', ttHard: 'Hard', ttRound: 'Round', ttBestFive: 'Best',
            ttYou: 'You', ttPlayer: n => 'Player ' + n, ttComputer: 'CPU', ttControls: 'Throwing controls', ttCanvas: 'Throwing field. Drag sideways to inspect the field or overview; release a throw to return to the thrower and follow the trash.',
            ttAngle: 'Angle', ttPower: 'Power', ttLower: 'Lower angle', ttRaise: 'Raise angle', ttAngleHint: '← / → to adjust',
            ttHold: 'Hold to charge', ttRelease: 'Release to throw', ttReleaseKey: ' · Space', ttCharging: 'Release to throw', ttWait: 'Watch the throw',
            ttNoLast: 'Your last throw appears here', ttLast: (a, p) => 'Last: ' + a + '° / ' + p + ' power',
            ttPoints: values => 'Bins ' + values.join(' / ') + ' · Contact −5', ttReady: "I'm ready", ttHandoff: name => 'Pass the device to ' + name + '.',
            ttAim: 'Choose an angle. Hold, then release.', ttCpuAim: 'CPU is lining up a throw…', ttFlying: 'In flight…',
            ttBasket: points => 'In! +' + points, ttRim: 'Off the rim. Try a little more height.', ttShort: 'Too short. Try more power.',
            ttLong: 'Too far. Try less power.', ttGap: 'Between the bins. Adjust angle or power.', ttTimeout: 'Time up. No points.',
            ttObstacle: name => 'Hit ' + name + '. −5', ttBoss: 'the boss', ttWalker: 'the walker', ttCart: 'the cart', ttBird: 'a bird',
            ttCalm: 'No wind', ttWind: (arrow, n) => arrow + ' Wind ' + n, ttTime: n => n + 's to release',
            ttReadyTitle: 'Find your angle.', ttIntro: 'Set an angle. Hold to charge. Release to land it.',
            ttStart: 'Start throwing', ttAgain: 'Play again', ttWinner: name => name + ' wins!', ttDraw: 'A draw!',
            ttFinal: (a, b) => a + ' : ' + b, ttExtra: n => 'Extra ' + n,
            ttTruck: 'Wait for me! · garbage truck', ttTrashbag: 'Knotted trash bag', ttCitybag: 'Official city trash bag', ttRedbag: 'Striped market bag', ttWovenbag: 'Grandma’s woven bag', ttClearbag: 'Recycling bag', ttScrapbag: 'Bag of leftovers',
            ttRicecooker: 'Retired rice cooker', ttFan: 'Wobbly electric fan', ttPomelo: 'Pomelo rind hat', ttBreakfast: 'Breakfast-shop milk tea',
            ttTruckPoints: 'In the opening 10 · Power 70+ 15 · Flat smash at power 90+ 30 · Burst an oncoming load 10–20, double if the garbage truck does it',
            ttTruckIn: ['Swallowed! +10', 'Slammed in! The truck rocks. +15'],
            ttTruckKnock: (metres, points) => 'SMASHED! The truck went flying ' + metres + ' metres! +' + points,
            ttTruckLoad: { boxes: points => 'Boxes everywhere! +' + points, melons: points => 'Watermelon rain! +' + points, fireworks: points => 'You set off all the fireworks! +' + points },
            ttTruckBowl: { boxes: points => 'SMASHED, and straight through a load of boxes! +' + points, melons: points => 'SMASHED, and into a truck full of melons! +' + points, fireworks: points => 'SMASHED into the fireworks! What a show! +' + points },
            ttTruckLob: points => 'Hard enough! +' + points + '. Throw it in flat and the truck goes flying.', ttTruckMoving: points => 'Smashed in! +' + points + '. The truck was rolling away with it: wait for the brake lights, or go for full power.', ttTruckBounced: points => 'In off the bodywork: +' + points + '. Straight in would have sent it flying!',
            ttTruckShell: 'Clang! That was the truck’s body. Aim for the big dark opening.', ttTruckRim: 'Off the lip of the hopper. So close!',
            ttTruckShort: 'Did not catch up. Throw harder, or wait until the truck is closer.', ttTruckLong: 'Flew past the truck. Ease off, or throw while it pulls away.',
           
            ttHelpTruck: 'Wait for me!: get it into the big dark opening at the back of the garbage truck; anywhere in the opening counts for 10, and 70+ power makes it 15. Smash it in flat with 90+ power and the whole truck goes flying down the road: 30! Pickups come the other way, piled up with boxes, melons or fireworks. One in front of you: burst its load for 10 to 20, or let it pass. One still ahead of the truck: knock the truck into it and the load pays double. While the truck is driving it rolls with the blow and takes nearly full power, so go when it stops. Try 15°: start charging as its brake lights come on and let go at about 96 power.',
            ttHelp1: 'Point the mouse where you want to aim, hold to charge, let go to throw. On a keyboard use the arrow keys and Space; on a phone, the slider and the button. Drag the small map below to look around.',
            ttHelp2: 'Each bin shows its points; narrower openings score more. Hitting a person, animal or cleaner costs 5.',
            ttDrift: n => ['Wind barely moves it', 'Wind moves it a little', 'Wind moves it a fair way', 'Wind carries it far'][n], ttHelp3: 'In calm air every object flies the same way. Wind pushes light trash far and barely moves heavy trash; the arrows beside the trash show how far this wind will carry it. Rain is only weather. In a round, both players get the same trash and weather.',
            ttHelp4: 'Matches have five rounds and 12 seconds per throw (no limit against the easy CPU); ties play up to three extra rounds. P pauses, R returns to ready, M mutes.',
        },
        zh: {
            ttLaunching: '準備出手…', ttName: '丟垃圾', ttOnline: '連線對戰', ttRoom: '連線房間', ttArena: '街頭競技場・多層挑戰', ttParrot: '寵物鸚鵡',
            ttMouseAim: '滑鼠移動瞄準，按住蓄力，放開就丟。', ttMouseIntro: '滑鼠移動瞄準，按住蓄力，放開就丟。', ttMouseCharge: '放開就丟，按右鍵可取消。', ttTouchCharge: '手指滑離按鈕可取消。', ttLetGoCancel: '放開取消', ttYourTurn: '換你丟', ttTheirTurn: name => '換' + name + '丟', ttRoundTurn: (round, turn) => '第' + round + '回合・' + turn,
            ttInputInterrupted: '手勢已被系統中斷，請重新按住並放開投擲。',
            ttReceipt: '沒中的發票', ttBubbletea: '喝完的珍奶', ttSnapback: '被踩扁的棒球帽', ttCassette: '磁帶被扯出來的卡帶', ttSpraycan: '噴完的噴漆罐', ttMic: '輸掉 battle 的麥克風', ttVinyl: '刮花黑膠唱片', ttDeck: '斷成一半的滑板', ttBoombox: '沒電的手提音響', ttSneaker: '開口笑球鞋', ttSettings: '遊戲設定', ttMode: '模式', ttPractice: '自由練習', ttCpu: '挑戰電腦', ttLocal: '同機雙人',
            ttScene: '場景', ttOffice: '辦公室・中距離', ttLiving: '客廳・短距離', ttPark: '公園・中距離', ttItem: '投擲物', ttPaper: '廢紙團', ttCan: '喝扁的汽水罐', ttBook: '過期漫畫',
            ttBottle: '空寶特瓶', ttCup: '隔夜咖啡杯', ttCarton: '空餅乾盒', ttPeel: '香蕉皮', ttApple: '蘋果核',
            ttLaptop: '退休筆電', ttMouse: '罷工滑鼠', ttFolder: '退件文件夾', ttVoodoo: '老闆詛咒娃娃', ttKeyboard: '掉鍵鍵盤', ttBadge: '失效識別證', ttStapler: '卡針訂書機', ttOvertime: '加班鬧鐘',
            ttSock: '孤單臭襪子', ttRemote: '失靈遙控器', ttBlock: '踩了會尖叫積木', ttDuck: '漏氣橡皮鴨', ttPacifier: '備用奶嘴', ttPlush: '開線恐龍玩偶', ttSlipper: '飛天拖鞋', ttRobot: '沒電機器人',
            ttLeaf: '超大落葉', ttFrisbee: '裂開飛盤', ttShuttlecock: '禿毛羽球', ttDogbag: '打結寵物便袋', ttSeedbag: '鴿飼料袋', ttGnome: '退休花園小矮人', ttHelmet: '裂痕安全帽', ttBrick: '退休紅磚',
            ttCurrentTrash: '本投垃圾', ttClassLight: '怕風', ttClassNormal: '普通', ttClassHeavy: '不怕風', ttClassLightShort: '怕風', ttClassNormalShort: '普通', ttClassHeavyShort: '不怕風', ttAcWind: (arrow, n) => arrow + '冷氣風量' + n,
            ttPreviousWind: value => '上一投：' + value,
            ttConstruction: '工地・長距離', ttFanWind: (arrow, n) => arrow + '電扇風量' + n,
            ttScrewdriver: '螺絲起子', ttScrew: '螺絲', ttWrench: '板手', ttBento: '空便當盒', ttNotice: '施工告示單', ttBolt: '螺栓', ttOffcut: '木料', ttTape: '膠帶捲',
            ttCleaner: '清潔人員', ttWorker: '工人', ttPlanks: '木板', ttWheelbarrow: '推車',
            ttMother: '媽媽', ttBaby: '爬行寶寶',
            ttCleaning: n => n + '分桶：清潔人員前往清運', ttCleaningWork: n => n + '分桶：清運中', ttCleaned: n => n + '分桶已清空，清潔人員離場中',
            ttQaScore: '本投測試分數',
            ttQaComplete: '測試判定：未入桶，０分；不寫入遊戲成績。', ttQaBasket: points => '測試判定：進桶，加' + points + '分；不寫入遊戲成績。',
            ttQaFreeComplete: '自由飛行測試完成；目前已關閉垃圾桶碰撞與計分。',
            ttBasketAfterHit: base => '碰撞 −5分 · 入桶 ＋' + base + '分',
            ttHitContinue: '碰撞扣５分，仍在飛行，入桶還能得分。',
            ttNearMiss: '差一點！', ttNext: label => '下一投：' + label, ttWithClass: (label, windClass) => label + '（' + windClass + '）',
            ttCalmWeather: '微風', ttBreezeWeather: '和風', ttStrongWeather: '強風',
            ttHurricaneWeather: '颶風！', ttAcMeltdownWeather: '冷氣暴走！', ttFanMeltdownWeather: '電扇失控！', ttTornado: '龍捲風', ttWhirlwind: '室內旋風',
            ttFlungBasket: points => '被旋風甩進桶！加' + points + '分', ttFlungMiss: '被旋風捲走，甩飛了。',
            ttEventHurricane: '颶風來襲！', ttEventAcMeltdown: '冷氣暴走！', ttEventFanMeltdown: '電扇失控！',
            ttEventHurricaneHint: '正常力道會被吹出場外，只有輕輕一按才有機會。',
            ttEventTornado: '龍捲風出沒！', ttEventWhirlwind: '室內旋風出沒！', ttEventTornadoHint: '飛進漏斗的垃圾會被甩到不知道哪裡去。',
            ttWeather: '天氣與風力', ttWindLight: '怕風：風一吹就飄', ttWindNormal: '普通：會被風吹偏', ttWindHeavy: '不怕風：幾乎吹不動', ttDebris: n => '場上垃圾：' + n + '件',
            ttFiles: '文件堆', ttUmbrella: '雨傘', ttBlocked: '被之前的垃圾擋住了，試著提高拋物線。',
            ttStrength: '電腦強度', ttEasy: '簡單', ttNormal: '普通', ttHard: '困難', ttRound: '回合', ttBestFive: '五回合最佳',
            ttYou: '你', ttPlayer: n => '玩家' + n, ttComputer: '電腦', ttControls: '投擲控制', ttCanvas: '投擲場地：可左右拖曳場景或全場小圖查看，出手時切回投擲者並跟隨垃圾。',
            ttAngle: '角度', ttPower: '力度', ttLower: '降低角度', ttRaise: '提高角度', ttAngleHint: '←／→調整角度',
            ttHold: '按住蓄力', ttRelease: '放開投擲', ttReleaseKey: '・空白鍵', ttCharging: '放開投擲', ttWait: '觀看投擲',
            ttNoLast: '上一投的角度與力度會留在這裡', ttLast: (a, p) => '上一投：' + a + '°／力度' + p,
            ttPoints: values => '桶分：' + values.join('／') + '・碰撞扣５分', ttReady: '準備好了', ttHandoff: name => '請把裝置交給' + name + '。',
            ttAim: '調整角度，按住蓄力後放開。', ttCpuAim: '電腦正在瞄準…', ttFlying: '飛行中…',
            ttBasket: points => '進桶！加' + points + '分', ttRim: '碰到桶緣了，試著再拋高一點。', ttShort: '太短了，試著增加力度。',
            ttLong: '太遠了，試著減少力度。', ttGap: '落在兩桶之間，調整角度或力度再試。', ttTimeout: '時間到，本投不計分。',
            ttObstacle: name => '撞到' + name + '，扣５分。', ttBoss: '老闆', ttWalker: '阿伯', ttCart: '推車', ttBird: '鳥',
            ttCalm: '無風', ttWind: (arrow, n) => arrow + '風力' + n, ttTime: n => '剩' + n + '秒出手',
            ttReadyTitle: '找準角度，丟進去。', ttIntro: '調整角度，按住蓄力，放開投擲。',
            ttStart: '開始投擲', ttAgain: '再來一場', ttWinner: name => name + '獲勝！', ttDraw: '平手！',
            ttFinal: (a, b) => a + '：' + b, ttExtra: n => '加賽' + n,
            ttTruck: '等等我啦！・追垃圾車', ttTrashbag: '打死結的垃圾袋', ttCitybag: '專用垃圾袋', ttRedbag: '紅白塑膠袋', ttWovenbag: '阿嬤的茄芷袋', ttClearbag: '回收透明袋', ttScrapbag: '滴湯的廚餘袋',
            ttRicecooker: '退休電鍋', ttFan: '搖頭電風扇', ttPomelo: '柚子皮帽', ttBreakfast: '喝完的早餐店奶茶',
            ttTruckPoints: '進洞10・力度70以上15・平平地用90以上砸進去30・砸爆對向來車10～20，垃圾車撞爆的加倍',
            ttTruckIn: ['被吃進去了！加10分', '大力灌進去，整台車都在晃！加15分'],
            ttTruckKnock: (metres, points) => '轟飛！垃圾車噴出去' + metres + '公尺！加' + points + '分',
            ttTruckLoad: { boxes: points => '紙箱滿天飛！加' + points + '分', melons: points => '西瓜雨！滿地開花，加' + points + '分', fireworks: points => '整車煙火被你點著了！加' + points + '分' },
            ttTruckBowl: { boxes: points => '轟飛！還撞爆一整車紙箱！加' + points + '分', melons: points => '轟飛！還撞爛一整車西瓜！加' + points + '分', fireworks: points => '轟飛！撞進煙火車，全炸了！加' + points + '分' },
            ttTruckLob: points => '夠大力！加' + points + '分，平平地砸進去就能轟飛', ttTruckMoving: points => '砸進去了！加' + points + '分。車在跑會卸掉力道，等煞車燈亮再砸，或蓄到全滿', ttTruckBounced: points => '撞一下才進！加' + points + '分，直接砸進洞就能轟飛',
            ttTruckShell: '哐！撞到車殼了，瞄準後面那個大黑洞。', ttTruckRim: '擦到斗緣彈走，差一點！',
            ttTruckShort: '沒追上車！再大力一點，或等車靠近再丟。', ttTruckLong: '飛過頭了！收一點力，或趁車開遠時再丟。',
           
            ttHelpTruck: '「等等我啦！」丟進垃圾車後面的大黑洞就算進，洞裡哪個位置都可以，10分；力度70以上15分。平平地用90以上的力度砸進去，整台車會往前轟飛，30分！對向會有發財車開過來，載著紙箱、西瓜或煙火：擋在你前面時，可以直接砸爆它拿10到20分，也可以等它過去；還在垃圾車前方時，把垃圾車轟過去一起撞爆，貨的分數加倍。車在跑的時候會卸掉力道，要接近全滿才轟得動，所以最好趁它停下來。可以先試15°：煞車燈一亮就開始蓄力，力度到96左右放開。',
            ttHelp1: '滑鼠指向哪裡就瞄哪裡，按住蓄力，放開出手；鍵盤用方向鍵和空白鍵，手機用下方的滑桿和按鈕。拖曳下方的小圖可查看各處。',
            ttHelp2: '各桶標示分數，桶口越窄分數越高；撞到人物、動物或清潔人員扣５分。',
            ttDrift: n => ['幾乎不會被吹偏', '會被吹偏一點', '會被吹偏不少', '會被吹偏很多'][n], ttHelp3: '無風時每種垃圾飛法都一樣；風會把輕的垃圾吹很遠，重的幾乎吹不動，垃圾旁的箭頭亮越多格，代表這陣風會把它吹得越偏。下雨只是天氣。同一回合雙方的垃圾與天氣相同。',
            ttHelp4: '比賽共五回合，每投限十二秒內出手（挑戰簡單電腦不限時）；平手最多加賽三回合。P暫停，R回到準備畫面，M靜音。',
        },
    };
    Object.assign(AC.i18n.STRINGS.en, strings.en); Object.assign(AC.i18n.STRINGS.zh, strings.zh);
    const t = AC.i18n.t, nodes = new Map(), $ = id => {
        if (!nodes.has(id)) nodes.set(id, document.getElementById(id));
        return nodes.get(id);
    };
    const fields = { mode: $('tt-mode'), scene: $('tt-scene'), difficulty: $('tt-difficulty') };
    // Physics QA is dev surface: offered only on a local server or a file:// page.
    // A saved QA preference elsewhere falls back to practice through R.config.
    const devHost = !window.location || ['localhost', '127.0.0.1', ''].includes(window.location.hostname);
    if (!devHost) { const option = fields.mode.querySelector('option[value="qa"]'); if (option) option.remove(); }
    const prefs = AC.prefs.get('trash-toss');
    // Every page opens on a match against the easy CPU: a clear, winnable goal (practice has no end and
    // records only count CPU matches). Only the scene is remembered; a first visit starts in the
    // office, the simplest and most familiar one.
    // Scenes saved before version 4 came from the old forced-arena rule, so they are not kept.
    const kept = prefs && prefs.version >= 4 ? prefs.scene : null;
    const saved = R.config({ mode: 'cpu', difficulty: 'easy', scene: kept || 'office', item: 'mixed' });
    Object.keys(fields).forEach(key => { fields[key].value = saved[key]; });
    const view = window.TrashTossView.create($('stage'));
    const cpu = window.TrashTossCPU.create();
    const ANGLE_REPEAT_DELAY = .3, ANGLE_REPEAT_SPEED = 12;
    let hudAt = -Infinity, paintAt = -Infinity, nextScenario = null, nextScenarioKey = '';
    let announcedScene = null;
    let hudAngle = null, hudPower = null;
    let online = null, netCache = null, netKey = '', netFinished = '', sending = false, pendingRelease = null, inputMessage = '';
    // The side column of css/trash-toss.css with its gap, and the least height the upright controls need.
    const COLUMN = 186, CONTROLS = 150, touch = window.matchMedia('(hover: none) and (pointer: coarse)');
    let arranged = '';
    // Mouse aiming: where the pointer last was, and whether the angle still has to follow it.
    let layout = '', slidOff = false, hover = null, hoverFresh = false, bannerKey = '';
    let shell, match, scene, pendingMatch, phase = 'aim', time = 0, power = 0, angle = 45;
    // ghost is the dashed path drawn this turn: the active player's own last flight (QA: the previous test).
    let ball = null, trail = [], ghost = [], ghosts = [null, null], result = null, resultTime = 0, plan = null;
    let charging = null, pointerId = null, chargeStart = 0, last = [null, null], angleCarry = 0;
    let angleHold = null;
    let angleDirection = 0, angleHeldSeconds = 0;
    let worldTime = 0, debris = [], resultPosition = null, releaseAt = null, intro = 0;
    let visualRain = 0, previousThrow = null, cleaning = R.createCleaning(), truck = R.createTruck(), feedback = [], drag = null;
    let previousFrame = null, updateStamp = null;
    const fx = window.TrashTossFX.create(AC.audio);
    let throwSerial = 0;
    // Feedback (sounds, confetti, dust, near misses) reads the flying object; it never changes the flight.
    function observeFx() {
        fx.observe(scene, ball, result, worldTime, isOnline() ? netKey : 'L' + throwSerial, { nearMiss: t('ttNearMiss') }, resultPosition);
    }
    const qa = window.TrashTossQA.create({ onThrow: startQaThrow, onClear: clearQa, getScene: () => scene });
    function isOnline() { return !!(online && online.game()); }
    function isQa() { return match && match.config.mode === 'qa'; }
    function isFree() { return match.config.mode === 'practice' || isQa(); }
    // Throws are timed except in free play and against the easy CPU, where a newcomer can take their time.
    function timed() { return !isFree() && !(match.config.mode === 'cpu' && match.config.difficulty === 'easy'); }
    // An object's name. Grams are not shown: flight depends only on the wind class, and a weight beside it could
    // contradict it (a 6 g screw shrugs the wind off, a 110 g frisbee catches it).
    function material(s) { return t('tt' + s.item[0].toUpperCase() + s.item.slice(1)); }
    // light / normal / heavy → ttClassLight…: how hard the wind pushes this object (the only per-object flight difference).
    function windClassKey(s) { const c = R.ITEMS[s.item].wind; return 'ttClass' + c[0].toUpperCase() + c.slice(1); }
    function materialWithClass(s) { return t('ttWithClass', material(s), t(windClassKey(s) + 'Short')); }
    function windLabel(s) {
        return !R.SCENES[s.scene].outdoor ? t(s.scene === 'living' ? 'ttFanWind' : 'ttAcWind', s.wind < 0 ? '←' : '→', Math.abs(s.wind)) :
            s.wind === 0 ? t('ttCalm') : t('ttWind', s.wind > 0 ? '→' : '←', Math.abs(s.wind));
    }
    function chosen() { return R.config(Object.fromEntries(Object.entries(fields).map(([key, node]) => [key, node.value]))); }
    function playerName(index) {
        if (isOnline()) return online.game().names[index];
        return ['local', 'online'].includes(match.config.mode) ? t('ttPlayer', index + 1) : index === 0 ? t('ttYou') : t('ttComputer');
    }
    function isCpu() { return match.config.mode === 'cpu' && match.active === 1; }
    function canInput() { return shell && shell.isPlaying() && !isCpu() && !isQa() && !sending && !(online && online.isOpen()) && (match.config.mode !== 'online' || isOnline() && online.canControl()) && ['aim', 'charge'].includes(phase); }
    function modeKey() { const c = match ? match.config : chosen(); return [c.mode, c.scene, c.mode === 'cpu' ? c.difficulty : 'standard'].join('-'); }
    function setupLabel(c) { return t({ practice: 'ttPractice', cpu: 'ttCpu', local: 'ttLocal', qa: 'ttQaName', online: 'ttOnline' }[c.mode]) + ' · ' + t('tt' + c.scene[0].toUpperCase() + c.scene.slice(1)) +
        (c.mode === 'cpu' ? ' · ' + t('tt' + c.difficulty[0].toUpperCase() + c.difficulty.slice(1)) : ''); }
    function syncSettings() {
        const c = chosen();
        const locked = !!(online && online.inRoom());
        Object.values(fields).forEach(field => { field.disabled = locked; });
        $('tt-difficulty-field').hidden = c.mode !== 'cpu';
        // The room button only matters for online duels: shown when Online is picked or a room is open.
        $('tt-online-room').hidden = !online || (c.mode !== 'online' && !locked);
        // Drop the retired frame-rate preference when preferences are serialized.
        AC.prefs.set('trash-toss', Object.assign({ version: 4, motion: undefined }, c));
    }
    function cancelCharge() {
        angleHold = null; resetAngleRepeat(); charging = null; slidOff = false; pointerId = null; power = 0;
        if (phase === 'charge') phase = 'aim';
    }
    // The player takes the press back: nothing is thrown, the same turn and its clock go on.
    function callOff() {
        if (phase !== 'charge' || !canInput()) return false;
        cancelCharge(); inputMessage = ''; sync(); render(true); return true;
    }
    function letGo() { if (slidOff) callOff(); else release(true); }
    function interruptCharge() {
        if (phase !== 'charge') return;
        cancelCharge(); inputMessage = t('ttInputInterrupted'); sync(); render(true);
    }
    function beginTurn(handoff) {
        cpu.cancel();
        cancelCharge(); time = 0; ball = null; trail = []; result = null; pendingMatch = null;
        previousThrow = last[match.active];
        if (!isQa()) ghost = ghosts[match.active] || [];
        scene = R.scenario(match.config, match.round, match.seed);
        scene.cleaning = cleaning;
        // One truck drives through the whole match; a knock-out changes its timetable (R.truckHit).
        if (scene.truck) scene.truck = truck;
        if (isQa()) { qa.configureScene(scene); scene = qa.environment(scene); }
        if (worldTime === 0 || isQa()) visualRain = scene.rain;
        angle = last[match.active] ? last[match.active].angle : 45;
        phase = handoff ? 'handoff' : 'aim';
        releaseAt = null;
        plan = null; hoverFresh = !!hover;
        if (isCpu() && !intro) planCpu();
        sync();
    }
    // The CPU plans against the wind at the moment it starts its turn, so the opening sweep delays the request.
    function planCpu() {
        const turn = match;
        cpu.plan(scene, match.config.difficulty, match.seed + match.round * 101 + match.active, worldTime, debris, value => {
            if (match !== turn || !isCpu() || phase !== 'aim') return;
            plan = value;
            // A slow worker may finish after its intended release. Give the
            // CPU a visible release instead of firing during this callback.
            plan.releaseAt = Math.max(plan.releaseAt, time + .15);
            sync();
        });
    }
    function reset() {
        cpu.cancel(); previousFrame = null; intro = 0; view.skipSweep();
        hudAt = -Infinity; paintAt = -Infinity;
        pendingRelease = null; sending = false; inputMessage = '';
        if (isOnline()) { applyOnline(); return; }
        match = R.createMatch(chosen(), Date.now()); last = [null, null]; ghost = []; ghosts = [null, null]; debris = []; worldTime = 0;
        cleaning = R.createCleaning(); truck = R.createTruck(match.seed); feedback = []; drag = null; fx.reset();
        view.follow();
        qa.clear();
        resultPosition = null; beginTurn(false); syncSettings();
        if (shell) shell.refreshBest();
    }
    function beginCharge(source) {
        if (!canInput() || phase !== 'aim') return;
        inputMessage = ''; AC.audio.unlock(); charging = source; chargeStart = time; power = 0; phase = 'charge'; sync();
    }
    function stamp() { return window.performance ? window.performance.now() : Date.now(); }
    // The power bar is sampled once per 60 Hz step, but a person releases between steps.
    // Read the bar's value at the release instant, so power is not snapped to 1.28 steps.
    function releasePower() {
        if (isOnline()) return R.chargePower(Math.max(0, (online.now() - online.game().turnStartedAt) / 1000) - chargeStart);
        const since = updateStamp == null ? 0 : R.clamp((stamp() - updateStamp) / 1000, 0, 1 / 60);
        return R.chargePower(time - chargeStart + since);
    }
    function release(manual) {
        if (!shell.isPlaying() || phase !== 'charge') return;
        if (manual) power = releasePower();
        charging = null; pointerId = null;
        if (isOnline()) {
            drag = null; view.follow();
            const submittedAngle = angle, submittedPower = power;
            const attempt = { key: netKey };
            pendingRelease = attempt; inputMessage = '';
            phase = 'sending'; sending = true; sync();
            online.submit(submittedAngle, submittedPower).then(accepted => {
                if (pendingRelease !== attempt) return;
                // The transaction ack can precede the room subscription. Keep the
                // held item and lock this throw until the new sequence is observed.
                if (!accepted) { pendingRelease = null; sending = false; if (phase === 'sending') phase = 'aim'; }
                applyOnline(); sync(); render(true);
            }).catch(() => {
                if (pendingRelease !== attempt) return;
                pendingRelease = null; sending = false; phase = 'aim';
                inputMessage = t('ttNetRetry'); sync(); render(true);
            });
            return;
        }
        drag = null; view.follow();
        releaseAt = worldTime;
        ball = R.launch(scene, angle, power, releaseAt); trail = [{ x: ball.x, y: ball.y }];
        last[match.active] = { angle, power, item: scene.item, grams: scene.grams,
            scene: scene.scene, wind: scene.wind, weather: scene.weather, event: scene.event }; phase = 'flight'; AC.audio.play('click'); sync();
    }
    function startQaThrow(input) {
        if (!isQa() || !shell.isPlaying() || phase !== 'aim') return;
        previousThrow = last[match.active];
        scene = qa.environment(scene, input); visualRain = scene.rain;
        ghost = trail.slice(); debris = []; trail = []; result = null; resultPosition = null;
        angle = input.angle; power = input.power; phase = 'charge';
        qa.record(scene, input); release();
    }
    function clearQa() {
        if (!isQa()) return;
        cancelCharge(); phase = 'aim'; releaseAt = null; ball = null; debris = []; trail = []; ghost = []; result = null; pendingMatch = null;
        previousThrow = null; last[match.active] = null;
        scene = qa.environment(scene); visualRain = scene.rain; sync(); render();
    }
    function finish(value) {
        R.truckHit(scene.truck, value, worldTime);
        result = value; resultTime = 0; phase = 'result'; charging = null; pointerId = null; throwSerial++;
        const controls = value.kind === 'timeout' ? {} : { angle, power, releaseAt: ball.time - ball.age };
        pendingMatch = isQa() ? null : R.settle(match, value, controls);
        resultPosition = ball ? { x: ball.x, y: ball.y } : null;
        if (ball && !ball.removed) {
            debris.push(ball);
            if (debris.length > R.WORLD.debrisLimit) debris.shift();
        }
        ball = null;
        sync();
    }
    const OBSTACLE_NAMES = { boss: 'ttBoss', walker: 'ttWalker', cart: 'ttCart', bird: 'ttBird', files: 'ttFiles', umbrella: 'ttUmbrella', cleaner: 'ttCleaner',
        worker: 'ttWorker', 'worker-far': 'ttWorker', planks: 'ttPlanks', wheelbarrow: 'ttWheelbarrow', mother: 'ttMother', baby: 'ttBaby', parrot: 'ttParrot' };
    function resultText() {
        if (!result) return '';
        if (isQa()) return scene.freeFlight ? t('ttQaFreeComplete') : result.kind === 'basket' ? t('ttQaBasket', result.points) : t('ttQaComplete');
        if (result.flung) return result.kind === 'basket' ? t('ttFlungBasket', result.points) : t('ttFlungMiss');
        if (scene.truck && result.kind !== 'timeout') {
            if (result.kind === 'load') return t('ttTruckLoad')[result.load](result.points);
            if (result.grade === 3) { const { blast } = scene.truck, metres = Math.round((blast.far - blast.x + R.TRUCK.run) / R.TRUCK.blast.metre); return result.chain ? t('ttTruckBowl')[result.chain.load](result.points) : t('ttTruckKnock', metres, result.points); }
            if (result.kind === 'basket') return result.almost ? t({ lob: 'ttTruckLob', moving: 'ttTruckMoving', bounced: 'ttTruckBounced' }[result.almost], result.points) : t('ttTruckIn')[result.grade - 1];
            return t({ shell: 'ttTruckShell', rim: 'ttTruckRim', short: 'ttTruckShort', long: 'ttTruckLong' }[result.reason]);
        }
        if (result.kind === 'basket') return result.penalty ? t('ttBasketAfterHit', result.basketPoints) : t('ttBasket', result.points);
        if (result.kind === 'timeout') return t('ttTimeout');
        if (result.kind === 'obstacle') return t('ttObstacle', t(OBSTACLE_NAMES[result.obstacle]));
        if (result.blocked) return t('ttBlocked');
        if (result.rim) return t('ttRim');
        return t(resultPosition.x < scene.bins[0].x ? 'ttShort' : resultPosition.x > scene.bins[scene.bins.length - 1].x ? 'ttLong' : 'ttGap');
    }
    // HUD writes touch the DOM only when a value changes, so an idle HUD causes no mutations.
    // Each section also skips its work while its own inputs, listed at its top, are unchanged.
    function putText(id, value) {
        const node = $(id);
        if (String(node.textContent) !== String(value)) node.textContent = value;
    }
    function putHidden(id, value) { const node = $(id); if (node.hidden !== value) node.hidden = value; }
    function putDisabled(id, value) { const node = $(id); if (node.disabled !== value) node.disabled = value; }
    function putClass(node, name, on) { if (node.classList.contains(name) !== on) node.classList.toggle(name, on); }
    // For writes whose DOM value reads back normalized (styles) or that go through other modules.
    const written = new Map();
    function putOnce(key, value, write) { if (written.get(key) !== value) { written.set(key, value); write(value); } }
    let sectionInputs = {};
    function unchanged(section, ...inputs) {
        const old = sectionInputs[section];
        if (old && old.length === inputs.length && inputs.every((value, i) => value === old[i])) return true;
        sectionInputs[section] = inputs; return false;
    }
    function syncPower(force) {
        // Match the 60 Hz charge calculation; the rest of the HUD is capped at 30 Hz.
        if (!force && hudPower === power) return;
        if (force || Math.round(hudPower) !== Math.round(power)) $('tt-power-meter').setAttribute('aria-valuenow', Math.round(power));
        hudPower = power; putText('tt-power-value', Math.round(power));
        $('tt-power-fill').style.transform = 'scaleX(' + power / 100 + ')';
        // On the truck map the bar says when this throw enters the strong and the knock-out zone.
        const zone = scene && scene.truck ? ['', 'strong', 'mighty'][R.promise(scene, worldTime, angle, power) - 1] : '';
        putOnce('power-zone', zone, value => $('tt-power-meter').setAttribute('data-zone', value));
    }
    function syncAngle(force) {
        const shownAngle = Math.round(angle);
        if (!force && hudAngle === shownAngle) return;
        hudAngle = shownAngle; $('tt-angle').value = shownAngle;
        putText('tt-angle-value', shownAngle + '°');
    }
    function syncScores() {
        if (unchanged('scores', match, pendingMatch, result, phase, !!(ball && ball.hits.length), AC.i18n.locale)) return;
        const scores = (pendingMatch ? pendingMatch.scores : match.scores).slice();
        if (phase === 'flight' && ball.hits.length) scores[match.active] -= 5;
        putText('tt-score-a', isQa() ? result ? result.points : 0 : scores[0]); putText('tt-score-b', scores[1]);
        putText('tt-player-label', isQa() ? t('ttQaScore') : playerName(0)); putText('tt-rival-label', playerName(1));
        putHidden('tt-rival-stat', isFree()); putHidden('tt-best-stat', match.config.mode !== 'cpu');
        putClass($('tt-side-a'), 'is-active', match.active === 0);
        putClass($('tt-rival-stat'), 'is-active', match.active === 1);
    }
    function syncTurn() {
        if (unchanged('turn', match, AC.i18n.locale)) return;
        const practice = isFree();
        putText('tt-round', practice ? '∞' : match.round > R.ROUNDS ? t('ttExtra', match.round - R.ROUNDS) : match.round + ' / ' + R.ROUNDS);
        announceTurn();
    }
    // Indoors a hurricane is the A/C (office) or the fan (living room) running wild; a tornado is a whirlwind.
    function weatherName(s) {
        const indoor = !R.SCENES[s.scene].outdoor;
        // Rain never changes a flight, so ordinary rounds are named by their wind alone (rain still shows in the scene).
        const windWord = { calm: 'Calm', drizzle: 'Breeze', rain: 'Breeze', breeze: 'Breeze', storm: 'Strong', strong: 'Strong' }[s.weather];
        const key = s.weather === 'hurricane' ? indoor ? s.scene === 'living' ? 'ttFanMeltdown' : 'ttAcMeltdown' : 'ttHurricane' : 'tt' + windWord;
        return t(key + 'Weather') + (s.event === 'tornado' ? ' · ' + t(indoor ? 'ttWhirlwind' : 'ttTornado') : '');
    }
    function syncConditions() {
        const job = cleaning.active;
        if (unchanged('conditions', scene, match, previousThrow, debris.length, job, job && job.cleared, job && worldTime >= job.arriveAt, AC.i18n.locale)) return;
        // The trash card: the name, then the wind class (icon and one word). Every object flies the same in calm
        // air, so the previous object is not repeated here; the next one is named in the scene bar.
        putText('tt-material', material(scene));
        $('tt-wind-class').setAttribute('data-wind-class', R.ITEMS[scene.item].wind);
        putText('tt-wind-class-label', t(windClassKey(scene)));
        // Drift arrows: this object in this wind, lit 0–3 and pointing downwind, so no number needs converting.
        const drift = R.drift(scene), arrows = $('tt-drift');
        arrows.setAttribute('data-level', drift.level);
        putClass(arrows, 'is-left', drift.direction < 0);
        arrows.setAttribute('aria-label', t('ttDrift', drift.level)); arrows.title = t('ttDrift', drift.level);
        putText('tt-points', scene.truck ? t('ttTruckPoints') : t('ttPoints', scene.bins.map(bin => bin.points)));
        putClass($('tt-power-meter'), 'has-zones', !!scene.truck);
        const nextRound = isFree() || match.turn === 1 ? match.round + 1 : match.round;
        const nextKey = [match.seed, match.config.mode, match.config.scene, match.config.item, nextRound].join(':');
        if (nextKey !== nextScenarioKey) { nextScenarioKey = nextKey; nextScenario = R.scenario(match.config, nextRound, match.seed); }
        putText('tt-next', t('ttNext', materialWithClass(nextScenario)));
        // On the truck map nothing stays on the field: litter leaves with the road, the truck keeps what it swallowed.
        putHidden('tt-debris', !!scene.truck);
        putText('tt-debris', t('ttDebris', debris.length));
        putHidden('tt-cleaning', !job || isQa());
        putText('tt-cleaning', job ? t(job.cleared ? 'ttCleaned' : worldTime >= job.arriveAt ? 'ttCleaningWork' : 'ttCleaning', job.points) : '');
        putText('tt-weather-name', weatherName(scene));
        putText('tt-wind', windLabel(scene));
        putHidden('tt-previous-wind', !previousThrow);
        putText('tt-previous-wind', previousThrow ? t('ttPreviousWind', windLabel(previousThrow)) : '');
        putClass($('tt-wind-icon'), 'is-left', scene.wind < 0);
        // Rare events are announced by a banner over the field for a few seconds at the
        // start of each throw, then it fades so it never hides bins or the flight on a
        // phone; the alert-tinted weather card keeps naming the event for the round.
        const event = scene.event, indoor = !R.SCENES[scene.scene].outdoor;
        putHidden('tt-event', !event);
        if (event && announcedScene !== scene) {
            announcedScene = scene;
            const banner = $('tt-event');
            banner.classList.toggle('is-announcing', false); void banner.offsetWidth; // restart the CSS animation
            banner.classList.toggle('is-announcing', true);
        }
        putClass($('tt-event'), 'is-tornado', event === 'tornado');
        putClass($('tt-weather-name').parentElement, 'is-alert', !!event);
        const title = event === 'hurricane' ? t(indoor ? scene.scene === 'living' ? 'ttEventFanMeltdown' : 'ttEventAcMeltdown' : 'ttEventHurricane')
            : event === 'tornado' ? t(indoor ? 'ttEventWhirlwind' : 'ttEventTornado') : '';
        putText('tt-event-title', title);
        putText('tt-event-hint', event ? t(event === 'hurricane' ? 'ttEventHurricaneHint' : 'ttEventTornadoHint') : '');
    }
    function syncModePanels() {
        const qaMode = isQa();
        if (unchanged('modes', qaMode, scene, phase, shell && shell.isPlaying(), AC.i18n.locale)) return;
        putHidden('tt-next', qaMode); putHidden('tt-qa-panel', !qaMode); putHidden('tt-qa-hud', !qaMode); putHidden('tt-qa-legend', !qaMode); putHidden('tt-normal-controls', qaMode);
        putClass($('stage').parentElement, 'is-qa', qaMode);
        putText('tt-qa-hud-title', t(scene.freeFlight ? 'ttQaHudFree' : 'ttQaHudBins'));
        putOnce('qa-ready', qaMode && !!shell && shell.isPlaying() && phase === 'aim', value => qa.ready(value));
    }
    function syncControls() {
        const input = canInput();
        if (unchanged('controls', input, slidOff, phase, match, last[match.active], AC.i18n.locale)) return;
        putClass($('tt-game'), 'can-aim', input);
        for (const id of ['tt-angle', 'tt-angle-down', 'tt-angle-up', 'tt-throw']) putDisabled(id, !input);
        putClass($('tt-throw'), 'is-charging', phase === 'charge' && !slidOff);
        putText('tt-throw-label', t(!input ? 'ttWait' : slidOff ? 'ttLetGoCancel' : phase === 'charge' ? 'ttCharging' : 'ttHold'));
        const previous = last[match.active];
        putText('tt-last', previous ? material(previous) + ' · ' + t('ttLast', Math.round(previous.angle), Math.round(previous.power)) : t('ttNoLast'));
        putHidden('tt-last-mark', !previous);
        if (previous) putOnce('last-mark', previous.power + '%', value => { $('tt-last-mark').style.left = value; });
    }
    function statusText() {
        if (inputMessage) return inputMessage;
        if (sending) return t('ttNetSending');
        if (isOnline() && !online.canControl() && phase === 'aim') return t('ttNetTurn');
        if (result) return resultText();
        if (phase === 'handoff') return t('ttHandoff', playerName(match.active));
        if (phase === 'launch') return t('ttLaunching');
        if (phase === 'flight') return t(ball && ball.hits.length ? 'ttHitContinue' : 'ttFlying');
        if (isCpu()) return t('ttCpuAim');
        if (phase === 'charge') return t(layout === 'wide' ? 'ttMouseCharge' : 'ttTouchCharge');
        const previous = last[match.active];
        if (previous) return t('ttLast', Math.round(previous.angle), Math.round(previous.power));
        return t(layout === 'wide' ? 'ttMouseAim' : 'ttAim');
    }
    // Say large, once, that the turn has passed on. The first throw of a match needs no such word.
    function announceTurn() {
        const key = isFree() || match.over ? '' : match.round + ':' + match.turn;
        if (key === bannerKey) return;
        const opening = !bannerKey || key === '1:0'; bannerKey = key;
        if (!key || opening || !shell || !shell.isPlaying()) return;
        const mine = match.config.mode === 'cpu' ? match.active === 0 : isOnline() && online.seat() === match.active;
        const turn = mine ? t('ttYourTurn') : t('ttTheirTurn', playerName(match.active));
        const banner = $('tt-banner');
        banner.textContent = match.turn === 0 ? t('ttRoundTurn', match.round, turn) : turn;
        banner.classList.remove('is-showing'); void banner.offsetWidth; banner.classList.add('is-showing');
    }
    function syncStatus() {
        const clock = timed() && ['aim', 'charge'].includes(phase) ? Math.max(0, Math.ceil(R.WORLD.turnSeconds - time)) : null;
        if (unchanged('status', inputMessage, sending, isOnline() && online.canControl(), result, phase, match, !!(ball && ball.hits.length),
            shell && shell.isPlaying(), clock, AC.i18n.locale)) return;
        putText('tt-status', statusText());
        putHidden('tt-ready', phase !== 'handoff'); putDisabled('tt-ready', !shell || !shell.isPlaying());
        putText('tt-clock', clock != null && shell && shell.isPlaying() ? t('ttTime', clock) : '');
    }
    function sync(force = true) {
        if (!match) return;
        if (!force && (document.hidden || online && online.isOpen())) return;
        syncPower(force);
        if (!force && worldTime >= hudAt && worldTime - hudAt < 1 / 30 - .0001) return;
        hudAt = worldTime;
        if (force) sectionInputs = {};
        syncAngle(force); syncScores(); syncTurn(); syncConditions(); syncModePanels(); syncControls(); syncStatus();
    }
    function applyOnline() {
        const g = online && online.game();
        if (!g) return;
        const key = g.matchId + ':' + g.seq;
        const changed = key !== netKey;
        if (changed && !netKey.startsWith(g.matchId + ':')) { ghosts = [null, null]; fx.reset(); }
        else if (changed && netCache && netCache.launched && netCache.trail.length > 1 && match) ghosts[match.active] = netCache.trail.slice();
        if (changed) {
            previousFrame = null;
            pendingRelease = null; sending = false; inputMessage = '';
            cancelCharge(); netKey = key; netCache = null; result = null; trail = []; feedback = [];
            if (g.status === 'flight') { drag = null; view.follow(); AC.audio.play('click'); }
        }
        const now = online.now();
        const wasLaunched = netCache && netCache.launched;
        if (netCache && Math.floor((now - g.originAt) * .06 + 1e-7) > netCache.world.tick) rememberFrame();
        netCache = window.TrashTossRoom.project(g, now, netCache);
        if (netCache.launched && !wasLaunched) paintAt = -Infinity;
        match = g.match; last = g.last; previousThrow = last[match.active];
        if (changed) ghost = ghosts[match.active] || [];
        scene = netCache.scene; cleaning = netCache.world.cleaning; worldTime = netCache.world.tick / 60;
        visualRain += R.clamp(scene.rain - visualRain, -.011, .011);
        debris = netCache.world.debris; ball = netCache.ball; trail = netCache.trail; feedback = netCache.feedback;
        result = netCache.result; resultPosition = g.outcome && g.outcome.position;
        if (scene.truck) fx.street(scene, worldTime);
        observeFx();
        pendingMatch = result && g.outcome ? g.outcome.match : null;
        time = Math.max(0, (now - g.turnStartedAt) / 1000);
        releaseAt = g.status === 'flight' && !g.shot.timeout ? (g.shot.at - g.originAt) / 1000 : null;
        if (g.status === 'flight') { angle = g.shot.angle; power = g.shot.power; phase = result ? 'result' : netCache.launched ? 'flight' : 'launch'; }
        else if (g.status === 'over') phase = 'over';
        else if (changed || !['aim', 'charge', 'sending'].includes(phase)) { phase = 'aim'; angle = previousThrow ? previousThrow.angle : 45; hoverFresh = !!hover; }
        if (phase === 'charge') power = R.chargePower(time - chargeStart);
        if (changed) Object.keys(fields).forEach(key => { if (fields[key].value !== match.config[key]) fields[key].value = match.config[key]; });
        if (g.status === 'over' && netFinished !== g.matchId) {
            netFinished = g.matchId;
            const seat = online.seat();
            const score = R.matchScore(match, seat);
            shell.gameOver({ score, win: match.winner === seat, meta: { scene: match.config.scene, rounds: match.round, online: true, endReason: g.endReason || 'score' } });
        }
    }
    function resetAngleRepeat() {
        angleCarry = 0; angleDirection = 0; angleHeldSeconds = 0;
    }
    // The angle stays adjustable while charging, so aim can be corrected up to the release.
    function canAim() { return canInput() && (phase === 'aim' || phase === 'charge'); }
    function adjustAngle(dt) {
        if (!canAim()) return;
        // The press fixes the mouse's angle: a hand that shakes while charging must not spoil the aim. Arrow keys still adjust it.
        if (hoverFresh && !intro && phase === 'aim') {
            const aimed = view.aimAt(scene, hover.x, hover.y);
            if (aimed != null) { angle = R.aimAngle(aimed); hoverFresh = false; }
        }
        const keys = shell.keyboard;
        const editing = document.activeElement && document.activeElement.matches('select, input, button:not(#tt-throw)');
        const direction = angleHold ? angleHold.delta : editing ? 0 : (keys.isDown('ArrowRight', 'ArrowUp') ? 1 : 0) - (keys.isDown('ArrowLeft', 'ArrowDown') ? 1 : 0);
        if (direction !== angleDirection) { resetAngleRepeat(); angleDirection = direction; }
        if (direction) {
            const previous = angleHeldSeconds;
            angleHeldSeconds += dt;
            // A short tap is exactly one degree; sustained input repeats after a grace period.
            const repeatSeconds = Math.max(0, angleHeldSeconds - ANGLE_REPEAT_DELAY) - Math.max(0, previous - ANGLE_REPEAT_DELAY);
            angleCarry += direction * repeatSeconds * ANGLE_REPEAT_SPEED;
            if (Math.abs(angleCarry) >= 1) { const delta = Math.trunc(angleCarry); angle = R.aimAngle(angle + delta); angleCarry -= delta; }
        }
    }
    function rememberFrame() {
        const bodies = new Map();
        for (const body of ball ? [...debris, ball] : debris) if (!body.resting && !body.removed) {
            bodies.set(body, { x: body.x, y: body.y, rotation: body.rotation });
        }
        previousFrame = { time: worldTime, bodies };
    }
    function update(dt) {
        if (isOnline()) {
            // Room deadlines/presence keep running, but a covered/hidden field
            // needs no local replay. Reconstruct it exactly when shown again.
            if (document.hidden || online.isOpen()) return;
            adjustAngle(dt); return;
        }
        rememberFrame(); updateStamp = stamp();
        worldTime += dt;
        if (scene.truck) fx.street(scene, worldTime);
        const rainStep = dt * .65;
        visualRain += R.clamp(scene.rain - visualRain, -rainStep, rainStep);
        for (const scrap of debris) if (!scrap.resting) R.advance(scene, scrap, dt, debris, true);
        R.advanceCleaning(scene, cleaning, debris, worldTime);
        debris = debris.filter(scrap => !scrap.removed);
        feedback = feedback.filter(event => worldTime - event.time < 1.5);
        if (phase === 'handoff') { sync(false); return; }
        if (phase === 'result') {
            resultTime += dt;
            if (isQa()) { if (resultTime >= R.WORLD.resultSeconds) { phase = 'aim'; sync(false); } return; }
            // Bigger baskets hold the result a little longer so their celebration is seen (fx.holdSeconds).
            observeFx();
            if (resultTime >= fx.holdSeconds()) {
                const previousPlayer = match.active;
                // A timeout has no flight; the player keeps their last real path.
                if (trail.length > 1) ghosts[previousPlayer] = trail.slice();
                match = pendingMatch;
                if (match.over) {
                    phase = 'over'; shell.gameOver({ score: R.matchScore(match, 0), win: match.winner === 0,
                        meta: { scene: match.config.scene, rounds: match.round } }); sync(false); return;
                }
                beginTurn(match.config.mode === 'local' && previousPlayer !== match.active);
            }
            return;
        }
        // The opening camera sweep holds the turn: its clock, the aim and the CPU wait until it ends or is skipped.
        if (intro > 0 && phase === 'aim') {
            intro = view.sweeping() ? intro - dt : 0;
            if (intro > 0) { sync(false); return; }
            intro = 0; if (isCpu() && !plan) planCpu();
        }
        time += dt;
        if (phase === 'flight') {
            const hadHit = ball.hits.length > 0;
            R.advance(scene, ball, dt, debris);
            if (!hadHit && ball.hits.length) feedback.push({ x: ball.x, y: ball.y, time: worldTime });
            if (isQa()) qa.live(scene, ball);
            trail.push({ x: ball.x, y: ball.y });
            if (ball.result) finish(ball.result);
            observeFx();
        } else {
            if (isCpu() && plan) {
                angle = plan.angle;
                if (phase === 'aim' && time >= plan.releaseAt - plan.power / 100 * R.WORLD.chargeSeconds) {
                    phase = 'charge'; chargeStart = plan.releaseAt - plan.power / 100 * R.WORLD.chargeSeconds;
                }
            } else adjustAngle(dt);
            if (phase === 'charge') {
                power = R.chargePower(time - chargeStart);
                if (isCpu() && time >= plan.releaseAt) { power = plan.power; release(); }
            }
            if (['aim', 'charge'].includes(phase) && timed() && time >= R.WORLD.turnSeconds) finish({ kind: 'timeout', points: 0 });
        }
        sync(false);
    }
    function render(force) {
        if (document.hidden || online && online.isOpen()) return;
        const now = window.performance ? window.performance.now() : worldTime * 1000;
        const interval = 1000 / 60;
        // At 60 Hz, +/-1 ms RAF jitter must not discard every early callback.
        // A quarter interval tolerates jitter while still skipping 120 Hz's
        // intermediate callbacks, which arrive half an interval apart.
        const tolerance = interval / 4;
        if (force !== true && now < paintAt + interval - tolerance) return;
        // Retain the RAF phase even after a missed deadline; do not reset it at
        // two intervals and turn one late callback into repeated dropped frames.
        paintAt = force !== true && Number.isFinite(paintAt) && now >= paintAt ?
            paintAt + Math.max(1, Math.floor((now - paintAt + tolerance) / interval)) * interval : now;
        if (isOnline() && shell && shell.isPlaying()) { applyOnline(); sync(false); }
        if (shell && !shell.isPlaying()) sync();
        let alpha = typeof force === 'number' ? R.clamp(force, 0, 1) : 1;
        if (isOnline() && previousFrame && worldTime > previousFrame.time) {
            const target = (online.now() - online.game().originAt) / 1000 - 1 / 60;
            alpha = R.clamp((target - previousFrame.time) / (worldTime - previousFrame.time), 0, 1);
        }
        view.render({ scene, time: worldTime, visualRain, angle, ball, trail, ghost, reference: isQa() ? qa.baseline() : null, result: isQa() ? null : result, debris, resultPosition, feedback,
            effects: fx.effects(worldTime), reactions: fx.reactions(worldTime),
            previous: shell && shell.isPlaying() && force !== true ? previousFrame : null, alpha,
            binContents: R.binContents(scene, debris), players: isFree() ? 1 : 2, active: match.active,
            playerLabels: ['P1', match.config.mode === 'cpu' ? 'CPU' : 'P2'],
            practice: isFree(), qa: isQa(),
            power, releaseAt, charging: ['charge', 'sending', 'launch'].includes(phase), aiming: ['aim', 'charge', 'handoff', 'sending', 'launch'].includes(phase) });
    }
    // Capture before the shared shell: the Space that starts a game must not also charge it.
    window.addEventListener('keydown', e => {
        if (!shell) return;
        if (intro && shell.isPlaying()) view.skipSweep();
        if (isOnline() && phase === 'over' && ['Space', 'Enter'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); online.playAgain(); return; }
        if (online && online.isOpen()) { e.stopImmediatePropagation(); return; }
        // A focused control keeps the keys it uses itself. The angle slider has no use for Space, so it still
        // charges the throw; buttons and the slider leave P, R, M and Escape to the shell.
        const control = e.target instanceof Element && e.target !== $('tt-throw') ? e.target.closest('select, input, button') : null;
        if (control && !(control === $('tt-angle') && e.code === 'Space')) {
            const typed = control !== $('tt-angle') && !control.matches('button');
            if (typed || ['Space', 'Enter'].includes(e.code) || e.key.startsWith('Arrow')) e.stopImmediatePropagation();
            return;
        }
        if (online && !isOnline() && chosen().mode === 'online' && ['Space', 'Enter'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); online.open(); return; }
        if (e.code === 'Escape' && callOff()) { e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (!shell.isPlaying()) { if (e.code === 'Space') e.preventDefault(); return; }
        if (e.key.startsWith('Arrow') && canInput()) {
            e.preventDefault();
            if (!e.repeat && canAim()) {
                resetAngleRepeat();
                angle = R.aimAngle(angle + (['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1)); sync();
            }
        }
        if (e.code !== 'Space' && !(e.code === 'Enter' && e.target === $('tt-throw'))) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (!e.repeat) beginCharge('key:' + e.code);
    }, true);
    window.addEventListener('keyup', e => {
        if (e.key && e.key.startsWith('Arrow')) resetAngleRepeat();
        if (charging === 'key:' + e.code) { e.preventDefault(); release(true); }
    }, true);
    // A slider or button used with the pointer hands the keyboard back, so Space charges a throw instead of pressing it
    // again. Keyboard clicks (detail 0) keep their focus.
    window.addEventListener('click', e => {
        const focused = document.activeElement;
        if (e.detail && shell.isPlaying() && focused && focused.matches('button, input[type="range"]')) focused.blur();
    });
    shell = AC.shell.create({ gameId: 'trash-toss', mode: modeKey, step: 1 / 60, restartToReady: true,
        analytics: () => isQa() || match.config.mode === 'online' && !isOnline() ? 0 : match.config.mode === 'local' ? 2 : 1,
        canRecord: () => match.config.mode === 'cpu',
        preventKeys: [], update, render, reset, canPause: () => !isOnline(), canRestart: () => !(online && online.inRoom()),
        hasProgress: enough => enough && !isQa(),
        onStart() {
            if (isOnline()) { applyOnline(); arrange(); sync(); return; }
            if (JSON.stringify(chosen()) !== JSON.stringify(match.config)) reset();
            arrange();
            // Each match opens with a sweep across the field so every bin is seen once.
            intro = isQa() ? 0 : view.sweep(scene);
            if (intro && isCpu()) { cpu.cancel(); plan = null; }
            sync();
            if (layout === 'side') $('tt-playfield').scrollIntoView({ block: 'start', behavior: 'smooth' });
            else if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'smooth' });
        },
        onPause() { cancelCharge(); sync(); }, onResume: sync,
        overlayContent(state) {
            $('tt-game').dataset.card = state; arrange();
            if (state === 'idle') return { title: t(chosen().mode === 'qa' ? 'ttQaName' : 'ttReadyTitle'),
                message: t(chosen().mode === 'qa' ? 'ttQaIntro' : layout === 'wide' ? 'ttMouseIntro' : 'ttIntro'), button: t('ttStart') };
            if (state === 'over') return { badge: match.winner == null ? 'gamepad-2' : 'trophy',
                title: match.winner == null ? t('ttDraw') : t('ttWinner', playerName(match.winner)),
                message: t('ttFinal', match.scores[0], match.scores[1]) + (isOnline() && online.game().endReason ? ' · ' + t(online.game().endReason === 'disconnected' ? 'ttNetExpired' : online.game().endReason === 'left' ? 'ttNetLeft' : 'ttNetLost') : ''), button: t('ttAgain') };
            return {};
        },
    });
    // How the page is arranged in this window (css/trash-toss.css), and how large the picture can be in it with
    // everything a throw needs still on the screen. The page itself is the site's usual one and scrolls as usual.
    function arrange() {
        const page = $('tt-game'), field = $('tt-playfield'), screen = $('tt-screen').offsetHeight;   // without the browser's own bars
        const upright = screen > window.innerWidth || window.innerWidth <= 620;
        page.dataset.layout = isQa() ? 'qa' : !touch.matches && !upright ? 'wide' : upright ? 'stack' : 'side';
        const width = field.clientWidth, top = Math.round(field.getBoundingClientRect().top + (window.scrollY || 0));
        const key = [page.dataset.layout, width, screen, top].join();
        if (key === arranged) return;
        arranged = key;
        if (layout !== page.dataset.layout) {
            layout = page.dataset.layout; sectionInputs = {};
            // The power is read where the player looks: beside the button on an upright phone, otherwise in the picture.
            const meter = document.querySelector('.tt-power-control');
            if (layout === 'stack' || layout === 'qa') $('tt-throw').before(meter); else $('tt-ready').before(meter);
        }
        if (layout === 'qa') { view.setSpace(0, 0); return; }
        const least = layout === 'stack' ? 200 : 240, room = screen - top - (layout === 'stack' ? CONTROLS + 18 : 14);
        const tall = layout === 'side' ? screen - 14 : Math.min(width * 608 / (layout === 'stack' ? 720 : 960), Math.max(room, least));
        view.setSpace(width, tall);
        // The throw button takes what is left below the picture, up to a comfortable size.
        page.style.setProperty('--console', layout === 'stack' ? Math.min(230, Math.max(CONTROLS - 10, screen - top - tall - 18)) + 'px' : '0px');
    }
    // The shell does not call reset during construction.
    reset(); arrange(); render(true);
    Object.values(fields).forEach(field => field.addEventListener('input', () => {
        // The start card lies over the field it describes, so a choice shows at once.
        if (shell.state === 'idle' && !isOnline()) { reset(); arrange(); render(true); } else syncSettings();
        shell.refreshOverlay();
    }));
    $('tt-ready').addEventListener('click', () => { if (shell.isPlaying()) { phase = 'aim'; sync(); } });
    window.addEventListener('pointerdown', () => { if (intro && shell.isPlaying()) view.skipSweep(); }, true);
    $('stage').addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.isPrimary === false) return;
        // With the whole window as the picture, pressing in it is the throw; only the small map below moves the view.
        if (layout === 'wide' && !view.inOverview(e.clientY)) {
            if (intro || !canInput() || phase !== 'aim') return;
            e.preventDefault();
            if (view.away()) { view.follow(); hoverFresh = true; hover = { x: e.clientX, y: e.clientY }; render(true); return; }
            hover = { x: e.clientX, y: e.clientY }; hoverFresh = true; adjustAngle(0);
            beginCharge('pointer'); pointerId = e.pointerId; $('stage').setPointerCapture(e.pointerId);
            return;
        }
        if (!view.canPan()) return;
        const overview = view.beginPan(e.clientX, e.clientY);
        drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, lastX: e.clientX, moving: overview };
        $('stage').setPointerCapture(e.pointerId);
        if (overview) render(true);
    });
    $('stage').addEventListener('pointermove', e => {
        if (layout === 'wide' && !drag && (e.pointerType === 'mouse' || e.pointerId === pointerId)) { hover = { x: e.clientX, y: e.clientY }; hoverFresh = true; return; }
        if (!drag || drag.id !== e.pointerId) return;
        if (!drag.moving && Math.abs(e.clientX - drag.startX) > 6 && Math.abs(e.clientX - drag.startX) > Math.abs(e.clientY - drag.startY)) drag.moving = true;
        if (drag.moving) { e.preventDefault(); view.panBy(e.clientX - drag.lastX, drag.startY, e.clientX); render(true); }
        drag.lastX = e.clientX;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('stage').addEventListener(type, e => { if (drag && drag.id === e.pointerId) drag = null; });
    $('tt-angle').addEventListener('input', e => { if (canAim()) { angle = Number(e.target.value); sync(); } });
    for (const [id, delta] of [['tt-angle-down', -1], ['tt-angle-up', 1]]) {
        const button = $(id);
        button.addEventListener('pointerdown', e => {
            // A second finger may adjust the angle while the first one holds the throw button.
            if (e.button !== 0 || (e.isPrimary === false && phase !== 'charge') || !canAim()) return;
            e.preventDefault(); angle = R.aimAngle(angle + delta); resetAngleRepeat();
            angleHold = { id: e.pointerId, delta }; button.setPointerCapture(e.pointerId); sync();
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, e => { if (angleHold && angleHold.id === e.pointerId) { angleHold = null; resetAngleRepeat(); } });
        button.addEventListener('click', e => {
            if (e.detail === 0 && canAim()) { angle = R.aimAngle(angle + delta); sync(); }
        });
    }
    $('tt-throw').addEventListener('pointerdown', e => {
        // Also accept a second finger when the first one is holding an angle button.
        if (e.button !== 0 || (e.isPrimary === false && !angleHold) || !canInput() || phase !== 'aim') return;
        e.preventDefault(); beginCharge('pointer'); pointerId = e.pointerId;
        try { $('tt-throw').setPointerCapture(e.pointerId); } catch (_) { /* Window/touch release still works without capture. */ }
    });
    window.addEventListener('pointerup', e => { if (charging === 'pointer' && e.pointerId === pointerId) letGo(); }, true);
    window.addEventListener('touchend', e => { if (!e.touches.length && charging === 'pointer') letGo(); }, { capture: true, passive: true });
    // Taking a press back: the finger slides off the button, or with a mouse the other button. (Escape: see keydown.)
    window.addEventListener('pointermove', e => {
        if (charging !== 'pointer' || e.pointerId !== pointerId) return;
        // A second button pressed while the first is held arrives as a move, not as a press of its own.
        if (e.buttons & 2) { callOff(); return; }
        if (layout === 'wide') return;
        const box = $('tt-throw').getBoundingClientRect(), slack = 24;
        const off = e.clientX < box.left - slack || e.clientX > box.right + slack || e.clientY < box.top - slack || e.clientY > box.bottom + slack;
        if (off !== slidOff) { slidOff = off; sync(); }
    }, true);
    window.addEventListener('pointercancel', e => { if (e.pointerId === pointerId) interruptCharge(); }, true);
    // Losing capture alone is not a cancelled gesture. Window pointerup/touchend
    // still releases the throw; pointercancel or blur explicitly cancels it.
    $('tt-game').addEventListener('contextmenu', e => {
        if (!e.target.closest('a[href], input:not([type="range"]), select, textarea, [contenteditable]')) e.preventDefault();
    });
    window.addEventListener('blur', () => { drag = null; if (phase === 'charge') interruptCharge(); else cancelCharge(); if (shell.isPlaying()) shell.pause(); });
    window.addEventListener('resize', () => { arrange(); sync(); render(true); });
    touch.addEventListener('change', () => { arranged = ''; arrange(); sync(); render(true); });
    // The browser can drop canvas contents (graphics process restart, reclaimed memory). The restored canvas is
    // blank with default state and so are the cached layers: set the scale again, rebuild them and repaint.
    $('stage').addEventListener('contextrestored', () => { view.fit(); render(true); });
    window.addEventListener('pagehide', event => { if (!event.persisted) cpu.destroy(); });
    if (window.createTrashTossOnline) {
        online = window.createTrashTossOnline({ settings: chosen,
            message: text => { inputMessage = text; sync(); },
            onOpen() { cancelCharge(); if (!isOnline() && shell.isPlaying()) shell.pause(); },
            onClose() { inputMessage = ''; if (isOnline()) applyOnline(); shell.refreshOverlay(); sync(); render(true); },
            onError(text) { cancelCharge(); inputMessage = text; sync(); },
            onConnection(connected, text) {
                if (!online.inRoom()) return;
                if (!connected) { cancelCharge(); inputMessage = text; }
                else {
                    if (inputMessage === t('ttNetReconnecting')) inputMessage = '';
                    if (isOnline()) applyOnline();
                }
                sync();
            },
            onChange(data) {
                const g = data && data.game;
                if (g && g.matchId) {
                    const fresh = !netKey.startsWith(g.matchId + ':');
                    applyOnline(); syncSettings();
                    if (g.status !== 'over' && !shell.isPlaying()) {
                        if (fresh) view.follow();
                        if (shell.state !== 'idle') shell.goIdle();
                        shell.start();
                    }
                    sync(); render(); shell.syncButtons();
                } else {
                    const waitingScene = data && data.options && data.options.scene;
                    const changedScene = waitingScene && waitingScene !== match.config.scene;
                    if (waitingScene) fields.scene.value = waitingScene;
                    const wasOnline = !!netKey;
                    netKey = ''; netCache = null; netFinished = ''; sending = false;
                    if (wasOnline || changedScene) { fields.mode.value = 'online'; shell.goIdle(); }
                    syncSettings(); shell.syncButtons();
                }
            },
        });
        $('tt-online-room').addEventListener('click', () => online.open());
        syncSettings();   // the room button's visibility depends on online being available
        $('overlay-btn').addEventListener('click', e => {
            if (chosen().mode !== 'online' && !isOnline()) return;
            e.preventDefault(); e.stopImmediatePropagation(); if (isOnline() && phase === 'over') online.playAgain(); else online.open();
        }, true);
    }
    AC.i18n.subscribe(() => { syncSettings(); sync(); render(true); });
})();
