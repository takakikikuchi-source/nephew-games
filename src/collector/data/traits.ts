// 生き物ごとの 特ちょう（いつも きいている）。
import type { TypeId } from './types';

export type TraitKind =
  | 'firstTurnX2' // 最初のターンだけ こうげき2倍
  | 'vsType' // ○○への ダメージ1.5倍
  | 'entryAtkDown' // 出たとき 相手のこうげきを下げる
  | 'entryAccDown' // 出たとき 相手のめいちゅうを下げる
  | 'hpUp' // HPが2割多い
  | 'stacksPlus' // 毒が1つ多くたまる
  | 'evadeFirst' // 最初のこうげきを1回よける
  | 'alwaysFirst' // かならず先に動く
  | 'firstTurnPrio' // 最初のターンは かならず先に動く
  | 'regen' // 毎ターンHPが少しもどる
  | 'contactAlways' // さわった相手に毒+1
  | 'atkMul' // こうげき2割強い
  | 'doubleHit' // こうげきが2回当たる
  | 'spdUp' // はやさが高い
  | 'dmgTaken' // うけるダメージ2割へる
  | 'pinchGuard' // HPが少ないとき うけるダメージ半分
  | 'crit' // ときどきダメージ2倍
  | 'sureHit' // 相手によけられない
  | 'slowStrong' // いつも後から動くが こうげき1.3倍
  | 'koHeal' // たおすと HP2割回復
  | 'endure' // 1回だけ HP1で たえる
  | 'eggFast' // たまごが150歩でかえる
  | 'pinchEvade' // HPが少ないとき1回だけよける
  | 'absorbPoison' // 毒わざを うけると 自分の毒わざが強くなる
  | 'psnPower'; // 毒わざの いりょく1.5倍

export interface Trait {
  name: string;
  kind: TraitKind;
  desc: string;
  type?: TypeId | TypeId[];
}

const t = (name: string, kind: TraitKind, desc: string, type?: TypeId | TypeId[]): Trait => ({ name, kind, desc, type });

export const TRAITS: Record<string, Trait> = {
  machibuse: t('まちぶせ', 'firstTurnX2', '{最初|さいしょ}の ターンだけ こうげき2ばい'),
  kaerudoku: t('カエルの{毒|どく}を ためる', 'vsType', '{両生類|りょうせいるい}への ダメージ1.5ばい', 'amp'),
  ikaku: t('いかく', 'entryAtkDown', '{出|で}たとき {相手|あいて}の こうげきを さげる'),
  eiyou: t('しっぽに えいよう', 'hpUp', 'HPが 2わり {多|おお}い'),
  moudoku: t('もうどく', 'stacksPlus', '{毒|どく}が 1つ {多|おお}く たまる'),
  moguru: t('もぐる', 'evadeFirst', '{最初|さいしょ}の こうげきを 1{回|かい} よける'),
  hebi: t('ヘビを たべる', 'vsType', '{爬虫類|はちゅうるい}への ダメージ1.5ばい', 'rep'),
  subayai: t('すばやい', 'alwaysFirst', 'かならず {先|さき}に うごく'),
  saisei: t('さいせい', 'regen', 'まいターン HPが {少|すこ}し もどる'),
  dokuhifu: t('どくの ひふ', 'contactAlways', 'さわった{相手|あいて}に {毒|どく}が 1 たまる'),
  ooago: t('おおあご', 'atkMul', 'こうげきが 2わり {強|つよ}い'),
  mure: t('むれ', 'doubleHit', 'こうげきが 2{回|かい} {当|あ}たる'),
  dokotoge: t('どくの トゲ', 'contactAlways', 'さわった{相手|あいて}に {毒|どく}が 1 たまる'),
  dokodemo: t('どこでも すむ', 'hpUp', 'HPが 2わり {多|おお}い'),
  hanoie: t('はの いえ', 'dmgTaken', 'うける ダメージが 2わり へる'),
  hanasanai: t('はなさない', 'doubleHit', 'こうげきが 2{回|かい} {当|あ}たる'),
  ashi: t('たくさんの あし', 'spdUp', 'はやさが {高|たか}い'),
  katai: t('かたい からだ', 'dmgTaken', 'うける ダメージが 2わり へる'),
  sunakakure: t('すなに かくれる', 'evadeFirst', '{最初|さいしょ}の こうげきを 1{回|かい} よける'),
  fukuramu: t('ふくらむ', 'pinchGuard', 'HPが {少|すく}ないとき、うける ダメージが {半分|はんぶん}'),
  gitai: t('ぎたい', 'evadeFirst', '{最初|さいしょ}の こうげきを 1{回|かい} よける'),
  shokushu: t('ながい しょくしゅ', 'contactAlways', 'さわった{相手|あいて}に {毒|どく}が 1 たまる'),
  yari: t('やりのような は', 'crit', 'ときどき ダメージ2ばい'),
  denki: t('でんきで さがす', 'sureHit', '{相手|あいて}に よけられない'),
  yukkuri: t('ゆっくり', 'slowStrong', 'いつも {後|あと}から うごくが、こうげき1.3ばい'),
  hayaashi: t('すばやい あし', 'spdUp', 'はやさが {高|たか}い'),
  kezume: t('つばさの けづめ', 'atkMul', 'こうげきが 2わり {強|つよ}い'),
  dokuhane: t('どくの はね', 'contactAlways', 'さわった{相手|あいて}に {毒|どく}が 1 たまる'),
  harapeko: t('いつも はらぺこ', 'koHeal', '{相手|あいて}を たおすと HPが 2わり もどる'),
  mizunonaka: t('みずの なか', 'vsType', '{海|うみ}の{生|い}き{物|もの}への ダメージ1.5ばい', 'sea'),
  ikinokori: t('いきのこり', 'endure', 'たおれそうな とき、1{回|かい}だけ HP1で たえる'),
  keikokumoyou: t('けいこくの もよう', 'entryAtkDown', '{出|で}たとき {相手|あいて}の こうげきを さげる'),
  kosodate: t('こそだて', 'eggFast', 'この カエルの たまごは 150{歩|ほ}で かえる'),
  sawaruto: t('さわると ただれる', 'contactAlways', 'さわった{相手|あいて}に {毒|どく}が 1 たまる'),
  shinimane: t('しにまね', 'pinchEvade', 'HPが {少|すく}ないとき、1{回|かい}だけ こうげきを よける'),
  kumogari: t('クモがり', 'vsType', 'クモ・サソリへの ダメージ1.5ばい', 'spi'),
  aminomachi: t('あみの まちぶせ', 'firstTurnX2', '{最初|さいしょ}の ターンだけ こうげき2ばい'),
  kakuresumu: t('かくれすむ', 'evadeFirst', '{最初|さいしょ}の こうげきを 1{回|かい} よける'),
  samayou: t('さまよう かりうど', 'alwaysFirst', 'かならず {先|さき}に うごく'),
  koumori: t('コウモリも たべる', 'vsType', '{鳥類|ちょうるい}・ほにゅう{類|るい}への ダメージ1.5ばい', ['bird', 'mam']),
  gonzuidama: t('ゴンズイだま', 'doubleHit', 'こうげきが 2{回|かい} {当|あ}たる'),
  togekarada: t('トゲの からだ', 'contactAlways', 'さわった{相手|あいて}に {毒|どく}が 1 たまる'),
  itadaku: t('どくを いただく', 'absorbPoison', '{毒|どく}わざを うけると、{自分|じぶん}の {毒|どく}わざで {毒|どく}が 1つ {多|おお}く たまる'),
  dokuhaki: t('どくを はく', 'entryAccDown', '{出|で}たとき {相手|あいて}の めいちゅうを さげる'),
  keikokushima: t('けいこくの しま', 'entryAtkDown', '{出|で}たとき {相手|あいて}の こうげきを さげる'),
  nagaikiba: t('ながい キバ', 'psnPower', '{毒|どく}わざの いりょく1.5ばい'),
  yorunokari: t('よるの かりうど', 'firstTurnPrio', '{最初|さいしょ}の ターンは かならず {先|さき}に うごく'),
  // ボス・キメラ
  dokunitsuyoi: t('{毒|どく}に つよい', 'dmgTaken', '{毒|どく}が たまりにくい'),
  kick: t('キック', 'vsType', '{爬虫類|はちゅうるい}への ダメージ1.5ばい', 'rep'),
  kataikoura: t('かたい こうら', 'dmgTaken', 'うける ダメージが 2わり へる'),
  henshin: t('へんしん', 'dmgTaken', 'ターンごとに タイプが かわる'),
};
