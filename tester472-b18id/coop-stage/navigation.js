(() => {
  'use strict';
  const languages = ['ko', 'en', 'ja', 'zh', 'id'];
  const languageNames = ['한국어', 'English', '日本語', '中文', 'Bahasa Indonesia'];
  function select(...words) {
    const language = I18n.language, translated = words[languages.indexOf(language)];
    if (translated !== undefined) return translated;
    if (language === 'id') return TugIndonesian.text(words[0], words[1]);
    const original = T(words[0]);
    return original !== words[0] ? original : words[1] ?? words[0];
  }

  const helm = {
    vessel: ['연습 선박', 'Training vessel', '練習船', '练习船舶', 'Kapal latihan'],
    sternAsd: ['선미 ASD 레버', 'Stern ASD', '船尾ASDレバー', '艉部ASD操纵杆', 'ASD buritan'],
    port: ['좌현', 'PORT', '左舷', '左舷', 'Kiri'],
    starboard: ['우현', 'STBD', '右舷', '右舷', 'Kanan'],
    bowThruster: ['선수 스러스터', 'Bow thruster', 'バウスラスター', '艏侧推', 'Pendorong haluan'],
    bowLever: ['선수 스러스터 레버', 'Bow thruster lever', 'バウスラスターレバー', '艏侧推操纵杆', 'Tuas pendorong haluan'],
    neutral: ['중립', 'Neutral', '中立', '空挡', 'Netral'],
    tide: ['물때', 'Tide', '潮汐', '潮汐', 'Pasang surut'],
    current: ['조류', 'Current', '潮流', '潮流', 'Arus'],
    noCurrent: ['조류 없음', 'No current', '潮流なし', '无潮流', 'Tanpa arus'],
    currentStrength: ['조류 세기', 'Current strength', '潮流の強さ', '潮流强度', 'Kekuatan arus'],
    flood: ['밀물', 'Flood tide', '上げ潮', '涨潮', 'Pasang'],
    ebb: ['썰물', 'Ebb tide', '下げ潮', '落潮', 'Surut'],
    light: ['약함', 'Weak', '弱', '弱', 'Lemah'],
    strong: ['강함', 'Strong', '強', '强', 'Kuat'],
    wind: ['바람', 'Wind', '風', '风', 'Angin'],
    windFrom: ['바람 · ', 'Wind FROM ', '風向（来る方向）', '风向（来向）', 'Angin dari '],
    windBearing: ['불어오는 방향', 'bearing wind comes from', '風が吹いてくる方位', '风吹来的方位', 'arah asal angin'],
    waterBearing: ['흘러가는 방향', 'direction water travels to', '潮流が向かう方位', '潮流流向', 'arah aliran air'],
    calm: ['없음', 'Calm', '無風', '无风', 'Tenang']
  };
  const controlText = key => select(...helm[key]);

  const stageNames = [
    ['魚市場の競り', '鱼市拍卖', 'Lelang ikan'],
    ['カモメの入り江', '海鸥湾', 'Teluk camar'],
    ['市場の周回航路', '鱼市环线', 'Alur melingkar pasar ikan'],
    ['三叉タグ基地', '三叉拖轮基地', 'Pangkalan tunda trisula'],
    ['くし形桟橋', '梳形码头', 'Dermaga sisir'],
    ['三日月の防波堤', '新月防波堤', 'Pemecah gelombang sabit'],
    ['フェリーの交差航路', '渡轮交错航道', 'Alur silang feri'],
    ['双子ターミナル', '双子客运码头', 'Terminal kembar'],
    ['水先船の周回航路', '引航艇环线', 'Putaran kapal pandu'],
    ['防波堤の間', '防波堤缺口', 'Celah pemecah gelombang'],
    ['北岬の迂回', '北岬绕航', 'Lintasan Tanjung Utara'],
    ['三角島の避泊地', '三角岛避风区', 'Lindungan Pulau Segitiga'],
    ['東のコンテナ置場', '东部集装箱堆场', 'Lapangan peti kemas timur'],
    ['ガントリー区画', '龙门吊作业区', 'Blok derek gantri'],
    ['積み替え航路', '转运水道', 'Alur alih muat'],
    ['パイプライン岸壁', '管线码头', 'Dermaga pipa'],
    ['タンク地区の分岐', '油罐区岔道', 'Percabangan alur tangki'],
    ['沖のドルフィン', '海上系泊墩', 'Tambatan lepas pantai'],
    ['製鉄所の段状岸壁', '钢厂阶梯码头', 'Dermaga bertingkat pabrik baja'],
    ['鉱石埠頭の8の字航路', '矿石码头八字航线', 'Alur angka delapan dermaga bijih'],
    ['台船作業場', '驳船作业场', 'Pangkalan tongkang'],
    ['砂利船の狭水路', '砂石船窄航道', 'Alur sempit kapal kerikil'],
    ['工場の横持ち作業', '工厂转运', 'Pemindahan muatan pabrik'],
    ['埋立地のカーブ', '围填区弯道', 'Tikungan reklamasi'],
    ['橋梁工事', '桥梁施工区', 'Proyek jembatan'],
    ['海の堤防', '海堤', 'Tanggul laut'],
    ['内港のらせん航路', '内港螺旋航线', 'Alur spiral pelabuhan dalam'],
    ['折り返し運河', '折返运河', 'Kanal putar balik'],
    ['双子島の主航路', '双岛主航道', 'Alur utama Pulau Kembar'],
    ['3地区の総合航路', '三区综合航线', 'Lintasan tiga kawasan']
  ];

  function stageName(level) {
    if (window.StageCoop?.mission() && StageCoop.level() === level) {
      return CoopMission.local(CoopMission.get(CoopMission.id()).title);
    }
    return select(level.name, level.nameEn || level.name, ...(stageNames[(level.originalStageNo ?? level.stageNo) - 1] || []));
  }

  function berthName(first, hasFirst = true) {
    if (first) return select('1차 접안', 'Berth 1', '第1着岸', '第一处靠泊', 'Sandar pertama');
    if (hasFirst) return select('2차 접안', 'Berth 2', '第2着岸', '第二处靠泊', 'Sandar kedua');
    return select('최종 접안', 'Final berth', '最終着岸', '最终靠泊', 'Sandar akhir');
  }

  function berthStatus(name, done, ready) {
    const status = done ? select('완료', 'Complete', '完了', '完成', 'Selesai') :
      ready ? select('구역 진입', 'Enter zone', '区域に入る', '进入区域', 'Masuk zona') :
        select('경로 통과 필요', 'Pass waypoints', '通過点を経由', '先通过航路点', 'Lewati titik lintasan');
    return name + ' · ' + status;
  }

  function nextTarget(level) {
    if (playMode !== 'stage' || gameStatus !== 'playing' || training) return null;
    if (window.StageCoop?.mission()) return CoopMission.chartTarget();
    const next = level.course?.[Stages.courseState(s, level).index];
    return level.barge && next?.stop ? s.barge || level.barge : next || level.goal;
  }

  const cargoDestination = () => select('운반 목표 구역', 'Cargo destination', '運搬先', '货物目标区', 'Tujuan muatan');

  function cargoTask(level, progress) {
    if (gameStatus === 'cleared') return select('운반 완료', 'Cargo delivered', '運搬完了', '运送完成', 'Muatan tiba');
    if (gameStatus === 'failed') return failReason === 'towline' ? CoopTowControls.local('parted') :
      select('운항 중단', 'Run ended', '航行中断', '航行中止', 'Pelayaran dihentikan');
    const barge = s.barge || level.barge;
    const next = level.course?.[progress.index];
    if (!barge.coopFree) return select('바지선에 접근해 예인줄 연결', 'Approach the barge to connect a towline',
      '台船に近づいて曳航索を接続', '靠近驳船连接拖缆', 'Dekati tongkang untuk menyambungkan tali tunda');
    if (s.lastHit && s.time - s.lastHit.time < 2) return select('충돌 · 내구도 ', 'Impact · Hull ', '衝突 · 耐久 ', '碰撞 · 耐久 ', 'Benturan · Lambung ') + Math.ceil(s.integrity) + '%';
    if (next) return select('운반 웨이포인트 ', 'Cargo waypoint ', '運搬通過点 ', '货物航路点 ', 'Titik lintasan muatan ') +
      progress.index + '/' + (level.course.length - 1) + ' · ' + Math.round(Math.hypot(next.x - barge.x, next.y - barge.y)) + ' m';
    return select('바지선 전체를 목표 구역에 넣으세요', 'Bring the entire barge inside the destination zone',
      '台船全体を運搬先の区域に入れてください', '将整艘驳船移入目标区', 'Masukkan seluruh tongkang ke zona tujuan');
  }

  function cargoBrief() {
    return [[
      select('예인줄 연결', 'Connect a towline', '曳航索の接続', '连接拖缆', 'Sambungkan tali tunda'),
      select('바지선 가까이 접근해 선수 또는 선미 버튼을 누르세요. 가까운 빨간 예인점에 연결됩니다. 두 척이 각자 줄을 연결할 수 있습니다.',
        'Approach the barge and use either winch to connect to a nearby red fitting. Both tugs can attach their own lines.',
        '台船に近づき、船首または船尾のボタンで近くの赤い点に接続します。2隻がそれぞれ接続できます。',
        '靠近驳船，按船首或船尾按钮连接附近红色拖点。两艘拖轮可以分别接缆。',
        'Dekati tongkang lalu gunakan winch haluan atau buritan untuk menyambung ke titik merah terdekat. Kedua kapal tunda dapat menyambungkan tali masing-masing.')
    ], [cargoDestination(), select('바지선으로 웨이포인트를 순서대로 통과하고 목표 구역에 바지선 전체를 넣으세요.',
      'Move the barge through the waypoints in order and bring the entire barge inside the destination zone.',
      '台船で通過点を順に通り、台船全体を目的区域に入れてください。',
      '用驳船依次通过航路点，并将整艘驳船移入目标区。',
      'Lewati titik lintasan secara berurutan dengan tongkang dan masukkan seluruh tongkang ke zona tujuan.')]];
  }

  // Draw in screen space so the diamond stays legible even on a whole-harbor map.
  function marker(ctx, x, y, size) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x + size, y);
    ctx.lineTo(x, y + size);
    ctx.lineTo(x - size, y);
    ctx.closePath();
    ctx.fillStyle = '#ff63cf';
    ctx.strokeStyle = '#32142c';
    ctx.lineWidth = size / 3;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function briefing(level, free) {
    if (free) return [
      [select('자유연습', 'Free practice', '自由練習', '自由练习', 'Latihan bebas'),
        select('', '', '時間制限のない開けた水域で操船を練習します。', '在开阔水域练习操船，无时间限制。', 'Berlatihlah di perairan terbuka tanpa batas waktu.')],
      [select('접안 연습', 'Docking practice', '着岸練習', '靠泊练习', 'Latihan sandar'),
        select('', '', '船体全体が指定区域に入ると着岸完了です。', '船体完全进入标记区域即完成靠泊。', 'Sandar selesai saat seluruh badan kapal masuk zona yang ditandai.')]
    ];
    const sections = [];
    if (level.berthStyle === 'side') sections.push([
      select('평행 접안', 'Parallel berth', '平行着岸', '平行靠泊', 'Sandar sejajar'),
      select('', '', '2隻の間で岸壁と平行に着岸できる間隔を確保してください。', '在两船之间留足空间，与码头平行靠泊。', 'Sisakan ruang untuk sandar sejajar dengan dermaga di antara dua kapal.')
    ]);
    if (level.intermediate) {
      const instruction = level.barge ? select('', '',
        '白い円の中心から7 m以内に入り、はしけとの船首方位差を30°以内に合わせます。1 kn以下で接続し、船体全体を黄色の区域に入れてください。',
        '驶入距白色圆心7米以内，将船首方向与驳船的偏差保持在30°以内。以不超过1节的速度连接，将整个船体驶入黄色区域。',
        'Dekati hingga 7 m dari pusat lingkaran putih dan sejajarkan haluan dalam selisih 30° terhadap tongkang. Sambungkan pada kecepatan maksimal 1 kn, lalu masukkan seluruh kapal tunda ke zona kuning.') :
        level.workInlet?.back ? select('', '', '船体全体を黄色の区域に入れてから、進入した水路を戻ってください。', '船体完全进入黄色区域后，从原航道退出。', 'Masukkan seluruh badan kapal ke zona kuning, lalu keluar melalui alur yang sama.') :
          select('', '', '最初の区域に着岸し、次の通過点へ進んでください。', '在第一处区域靠泊后，驶向下一个航路点。', 'Sandar di zona pertama, lalu lanjutkan ke titik lintasan berikutnya.');
      sections.push([berthName(true), instruction]);
    }
    const traffic = level.traffic?.length ? select('', '', ' 他船が横切るときは交差点の手前で待機してください。', ' 如有船舶横穿，请在交汇处前等候。', ' Tunggu sebelum persimpangan bila ada kapal melintas.') : '';
    sections.push([
      select('항로 이동', 'Transit', '航路を進む', '沿航线航行', 'Ikuti alur'),
      select('', '', '通過点を順に通り、最終着岸区域へ進んでください。', '依次通过航路点，驶向最终靠泊区域。', 'Lewati titik lintasan secara berurutan menuju zona sandar akhir.') + traffic
    ], [
      berthName(false, !!level.intermediate),
      level.barge ? select('', '', 'はしけ全体を最終区域に入れると完了です。進入方向は自由です。', '驳船完全进入最终区域即完成，进场方向不限。', 'Masukkan seluruh tongkang ke zona akhir dari arah mana pun untuk menyelesaikan misi.') :
        select('', '', '船体全体を最終区域に入れると完了です。進入方向は自由です。', '船体完全进入最终区域即完成，进场方向不限。', 'Masukkan seluruh badan kapal ke zona akhir dari arah mana pun untuk menyelesaikan misi.')
    ]);
    return sections;
  }

  window.TugNavigation = { languages, languageNames, select, controlText, stageName, berthName, berthStatus, nextTarget, marker, briefing,
    cargoDestination, cargoTask, cargoBrief };
})();
