/* ClassFlow Built-in University Academic Portal Directory */
(function (global) {
  'use strict';

  const SCHOOLS = [
    { name: '清华大学', alias: 'qh tsinghua thu 清华', system: '自研教务', url: 'https://zhjw.cic.tsinghua.edu.cn/' },
    { name: '北京大学', alias: 'bd pku 北大', system: '自研教务', url: 'https://portal.pku.edu.cn/' },
    { name: '浙江大学', alias: 'zd zju 浙大', system: '正方教务', url: 'https://zdbk.zju.edu.cn/' },
    { name: '复旦大学', alias: 'fd fdu 复旦', system: '自研教务', url: 'https://jwfw.fudan.edu.cn/' },
    { name: '上海交通大学', alias: 'sjtu 上交 交大', system: '自研教务', url: 'https://i.sjtu.edu.cn/' },
    { name: '南京大学', alias: 'nju 南大', system: '自研教务', url: 'https://elite.nju.edu.cn/' },
    { name: '中国科学技术大学', alias: 'ustc 中科大 科大', system: '树维教务', url: 'https://jw.ustc.edu.cn/' },
    { name: '武汉大学', alias: 'whu 武大', system: '正方教务', url: 'https://jwgl.whu.edu.cn/' },
    { name: '华中科技大学', alias: 'hust 华科 华中大', system: '自研教务', url: 'https://hub.hust.edu.cn/' },
    { name: '中山大学', alias: 'sysu 中大', system: '自研教务', url: 'https://jwxt.sysu.edu.cn/' },
    { name: '四川大学', alias: 'scu 川大', system: 'URP教务', url: 'https://zhjw.scu.edu.cn/' },
    { name: '西安交通大学', alias: 'xjtu 西交', system: '正方教务', url: 'https://ehall.xjtu.edu.cn/' },
    { name: '哈尔滨工业大学', alias: 'hit 哈工大', system: '自研教务', url: 'https://jwts.hit.edu.cn/' },
    { name: '北京航空航天大学', alias: 'buaa 北航', system: '自研教务', url: 'https://byxk.buaa.edu.cn/' },
    { name: '北京理工大学', alias: 'bit 北理', system: '强智教务', url: 'https://jwms.bit.edu.cn/' },
    { name: '同济大学', alias: 'tongji 同济', system: '自研教务', url: 'https://1.tongji.edu.cn/' },
    { name: '南开大学', alias: 'nku 南开', system: '树维教务', url: 'https://eamis.nankai.edu.cn/' },
    { name: '天津大学', alias: 'tju 天大', system: '树维教务', url: 'https://classes.tju.edu.cn/' },
    { name: '山东大学', alias: 'sdu 山大', system: '强智教务', url: 'https://bkjws.sdu.edu.cn/' },
    { name: '厦门大学', alias: 'xmu 厦大', system: '自研教务', url: 'https://jw.xmu.edu.cn/' },
    { name: '吉林大学', alias: 'jlu 吉大', system: '自研教务', url: 'https://iedu.jlu.edu.cn/' },
    { name: '中南大学', alias: 'csu 中南', system: '强智教务', url: 'https://csujwc.its.csu.edu.cn/' },
    { name: '湖南大学', alias: 'hnu 湖大', system: '强智教务', url: 'https://hdjw.hnu.edu.cn/' },
    { name: '东南大学', alias: 'seu 东南', system: '金智教务', url: 'https://ehall.seu.edu.cn/' },
    { name: '华南理工大学', alias: 'scut 华工', system: '正方教务', url: 'https://jw.scut.edu.cn/' },
    { name: '大连理工大学', alias: 'dlut 大工', system: '树维教务', url: 'https://jxgl.dlut.edu.cn/' },
    { name: '电子科技大学', alias: 'uestc 成电 电子科大', system: '树维教务', url: 'https://eams.uestc.edu.cn/' },
    { name: '西北工业大学', alias: 'nwpu 西工大', system: '树维教务', url: 'https://jwxt.nwpu.edu.cn/' },
    { name: '重庆大学', alias: 'cqu 重大', system: '自研教务', url: 'https://my.cqu.edu.cn/' },
    { name: '北京师范大学', alias: 'bnu 北师大', system: '青果教务', url: 'https://zyfw.bnu.edu.cn/' },
    { name: '中国人民大学', alias: 'ruc 人大', system: '微人大教务', url: 'https://jw.ruc.edu.cn/' },
    { name: '华东师范大学', alias: 'ecnu 华师大', system: '树维教务', url: 'https://jwgl.ecnu.edu.cn/' },
    { name: '兰州大学', alias: 'lzu 兰大', system: '正方教务', url: 'https://jwk.lzu.edu.cn/' },
    { name: '东北大学', alias: 'neu 东大', system: '树维教务', url: 'https://jwxt.neu.edu.cn/' },
    { name: '中国农业大学', alias: 'cau 农大', system: 'URP教务', url: 'https://jwgl.cau.edu.cn/' },
    { name: '中国海洋大学', alias: 'ouc 海大', system: '青果教务', url: 'https://jwgl.ouc.edu.cn/' },
    { name: '北京邮电大学', alias: 'bupt 北邮', system: '强智教务', url: 'https://jwgl.bupt.edu.cn/' },
    { name: '西安电子科技大学', alias: 'xidian 西电', system: '金智教务', url: 'https://ehall.xidian.edu.cn/' },
    { name: '南京航空航天大学', alias: 'nuaa 南航', system: '树维教务', url: 'https://aao.nuaa.edu.cn/' },
    { name: '南京理工大学', alias: 'njust 南理工', system: '强智教务', url: 'https://jwc.njust.edu.cn/' },
    { name: '苏州大学', alias: 'suda 苏大', system: '正方教务', url: 'https://jw.suda.edu.cn/' },
    { name: '合肥工业大学', alias: 'hfut 合工大', system: '树维教务', url: 'https://jxglstu.hfut.edu.cn/' },
    { name: '西南交通大学', alias: 'swjtu 西南交大', system: '自研教务', url: 'https://jwc.swjtu.edu.cn/' },
    { name: '深圳大学', alias: 'szu 深大', system: '正方教务', url: 'https://ehall.szu.edu.cn/' },
    { name: '杭州电子科技大学', alias: 'hdu 杭电', system: '正方教务', url: 'https://newjw.hdu.edu.cn/' },
    { name: '广东工业大学', alias: 'gdut 广工', system: '正方教务', url: 'https://jxfw.gdut.edu.cn/' },
    { name: '南京邮电大学', alias: 'njupt 南邮', system: '正方教务', url: 'https://jwxt.njupt.edu.cn/' },
    { name: '重庆邮电大学', alias: 'cqupt 重邮', system: '自研教务', url: 'https://jwzx.cqupt.edu.cn/' },
    { name: '上海财经大学', alias: 'sufe 上财', system: '树维教务', url: 'https://eams.sufe.edu.cn/' },
    { name: '中央财经大学', alias: 'cufe 央财', system: '正方教务', url: 'https://xuanke.cufe.edu.cn/' },
    { name: '中国政法大学', alias: 'cupl 法大', system: '强智教务', url: 'https://jw.cupl.edu.cn/' },
    { name: '暨南大学', alias: 'jnu 暨大', system: '正方教务', url: 'https://jwxt.jnu.edu.cn/' },
    { name: '郑州大学', alias: 'zzu 郑大', system: '自研教务', url: 'https://jw.v.zzu.edu.cn/' },
    { name: '云南大学', alias: 'ynu 云大', system: '金智教务', url: 'https://ehall.ynu.edu.cn/' },
    { name: '福州大学', alias: 'fzu 福大', system: '正方教务', url: 'https://jwch.fzu.edu.cn/' },
    { name: '南昌大学', alias: 'ncu 南昌大', system: '强智教务', url: 'https://jwc104.ncu.edu.cn/' },
    { name: '华中师范大学', alias: 'ccnu 华师', system: '正方教务', url: 'https://xk.ccnu.edu.cn/' },
    { name: '武汉理工大学', alias: 'whut 武理', system: '正方教务', url: 'https://zhlgd.whut.edu.cn/' },
    { name: '中国地质大学(武汉)', alias: 'cug 地大', system: '正方教务', url: 'https://jwgl.cug.edu.cn/' },
    { name: '中国矿业大学', alias: 'cumt 矿大', system: '正方教务', url: 'https://jwxt.cumt.edu.cn/' },
    { name: '中国石油大学(华东)', alias: 'upc 石大', system: '强智教务', url: 'https://jwxt.upc.edu.cn/' },
    { name: '上海大学', alias: 'shu 上大', system: '自研教务', url: 'https://cj.shu.edu.cn/' },
    { name: '南京师范大学', alias: 'njnu 南师大', system: '金智教务', url: 'https://ehall.njnu.edu.cn/' },
    { name: '浙江工业大学', alias: 'zjut 浙工大', system: '正方教务', url: 'https://www.gdjw.zjut.edu.cn/' },
    { name: '广东外语外贸大学', alias: 'gdufs 广外', system: '强智教务', url: 'https://jxgl.gdufs.edu.cn/' },
    { name: '广州大学', alias: 'gzhu 广大', system: '正方教务', url: 'https://jwxt.gzhu.edu.cn/' },
    { name: '北京交通大学', alias: 'bjtu 北交大', system: '自研教务', url: 'https://mis.bjtu.edu.cn/' },
    { name: '北京科技大学', alias: 'ustb 北科大', system: '强智教务', url: 'https://jwgl.ustb.edu.cn/' },
    { name: '北京化工大学', alias: 'buct 北化', system: '正方教务', url: 'https://jwglxt.buct.edu.cn/' },
    { name: '华北电力大学', alias: 'ncepu 华电', system: '正方教务', url: 'https://jwxt.ncepu.edu.cn/' }
  ];

  function searchSchools(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return SCHOOLS.slice(0, 8);
    return SCHOOLS.filter(s =>
      s.name.toLowerCase().includes(q) ||
      s.alias.toLowerCase().includes(q) ||
      s.system.toLowerCase().includes(q) ||
      s.url.toLowerCase().includes(q)
    ).slice(0, 12);
  }

  function buildSearchEngineUrl(query) {
    const q = String(query || '').trim();
    const keyword = q ? (q + ' 教务系统') : '大学 教务系统';
    return 'https://cn.bing.com/search?q=' + encodeURIComponent(keyword);
  }

  global.ClassFlowSchools = {
    SCHOOLS: SCHOOLS,
    searchSchools: searchSchools,
    buildSearchEngineUrl: buildSearchEngineUrl
  };
})(window);
