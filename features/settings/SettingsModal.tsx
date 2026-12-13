import { useEffect,useState,type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { LLMConfig } from '@/lib/llm';
import { useLocale,type Language,type Region,type DateFormat,type TimeFormat,type TimeZone } from '@/lib/locale';
import styles from './SettingsModal.module.css';
interface Props{open:boolean;tab?:'model'|'personalization'|'locale';config:LLMConfig;onSave:(cfg:LLMConfig)=>boolean|void;onClose:()=>void}
const PRESETS=[{name:'DeepSeek',baseUrl:'https://api.deepseek.com/v1',model:'deepseek-chat'},{name:'智谱 GLM',baseUrl:'https://open.bigmodel.cn/api/paas/v4',model:'glm-4-flash'},{name:'OpenAI',baseUrl:'https://api.openai.com/v1',model:'gpt-4o-mini'},{name:'OpenRouter',baseUrl:'https://openrouter.ai/api/v1',model:'deepseek/deepseek-chat'}];
export default function SettingsModal({open,tab='model',config,onSave,onClose}:Props){
const {language,setLanguage,region,setRegion,dateFormat,setDateFormat,timeFormat,setTimeFormat,timeZone,setTimeZone,t,resolvedLanguage,formatDate}=useLocale();
const [form,setForm]=useState<LLMConfig>(config),[keyDraft,setKeyDraft]=useState(''),[keyEditing,setKeyEditing]=useState(false),[saveError,setSaveError]=useState(''),[theme,setTheme]=useState<'light'|'dark'|'system'>('system'),[accent,setAccent]=useState('blue');
useEffect(()=>{if(open){setForm(config);setKeyDraft('');setKeyEditing(false);setSaveError('');const st=localStorage.getItem('spaceThink.theme'),sa=localStorage.getItem('spaceThink.accent');setTheme(st==='light'||st==='dark'||st==='system'?st:'system');setAccent(sa||'blue')}},[open,config]);
useEffect(()=>{if(!open)return;const fn=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};document.addEventListener('keydown',fn);return()=>document.removeEventListener('keydown',fn)},[open,onClose]);
if(!open||typeof document==='undefined')return null;
const applyTheme=(v:'light'|'dark'|'system')=>{setTheme(v);localStorage.setItem('spaceThink.theme',v);document.documentElement.dataset.theme=v};
const applyAccent=(v:string)=>{const a:Record<string,{color:string;soft:string}>={blue:{color:'#2f6bff',soft:'rgba(47, 107, 255, 0.08)'},purple:{color:'#8157e7',soft:'rgba(129, 87, 231, 0.10)'},green:{color:'#2d9d78',soft:'rgba(45, 157, 120, 0.10)'},orange:{color:'#d97706',soft:'rgba(217, 119, 6, 0.10)'}};setAccent(v);localStorage.setItem('spaceThink.accent',v);document.documentElement.style.setProperty('--st-color-accent',(a[v]||a.blue).color);document.documentElement.style.setProperty('--st-color-accent-soft',(a[v]||a.blue).soft)};
const field=(label:string,value:string,onChange:(v:string)=>void,options:{value:string;label:string}[]) => <label className={styles.field}><span>{t(label)}</span><select value={value} onChange={e=>onChange(e.target.value)}>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
return createPortal(<div className={styles.mask} onClick={onClose}><div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={e=>e.stopPropagation()}>
<h3 id="settings-title">{tab==='model'?t('模型接口'):tab==='locale'?t('语言与地区'):t('个性化')}</h3>
{tab==='locale'?<>
<p className={styles.description}>{t('选择界面语言、地区格式和时区。语言与地区格式可以独立设置。')}</p>
<div className={styles.section}><span className={styles.sectionTitle}>{t('界面语言')}</span>{field('界面语言',language,v=>setLanguage(v as Language),[{value:'system',label:t('自动（跟随系统）')},{value:'zh-CN',label:t('简体中文')},{value:'zh-TW',label:t('繁體中文')},{value:'en',label:'English'}])}</div>
<div className={styles.section}><span className={styles.sectionTitle}>{t('地区与格式')}</span>
{field('地区',region,v=>setRegion(v as Region),[{value:'auto',label:t('自动识别')},{value:'US',label:t('美国')},{value:'GB',label:t('英国')},{value:'CN',label:t('中国大陆')},{value:'TW',label:t('台湾')},{value:'JP',label:t('日本')}])}
{field('日期格式',dateFormat,v=>setDateFormat(v as DateFormat),[{value:'auto',label:t('跟随地区')},{value:'MM/DD/YYYY',label:'MM/DD/YYYY'},{value:'DD/MM/YYYY',label:'DD/MM/YYYY'},{value:'YYYY/MM/DD',label:'YYYY/MM/DD'}])}
{field('时间格式',timeFormat,v=>setTimeFormat(v as TimeFormat),[{value:'auto',label:t('跟随地区')},{value:'12h',label:t('12 小时制')},{value:'24h',label:t('24 小时制')}])}
{field('时区',timeZone,v=>setTimeZone(v as TimeZone),[{value:'auto',label:t('自动（设备时区）')},{value:'America/Los_Angeles',label:t('洛杉矶')},{value:'America/New_York',label:t('纽约')},{value:'Europe/London',label:t('伦敦')},{value:'Asia/Shanghai',label:t('上海')},{value:'Asia/Taipei',label:t('台北')},{value:'Asia/Tokyo',label:t('东京')}])}</div>
<div className={styles.preview}><strong>{t('预览')}</strong><span>{formatDate(Date.now())} · {new Intl.DateTimeFormat(resolvedLanguage==='en'?'en-US':resolvedLanguage,{hour:'numeric',minute:'2-digit',hour12:timeFormat==='12h'?true:timeFormat==='24h'?false:undefined,timeZone:timeZone==='auto'?undefined:timeZone}).format(new Date())}</span></div>
<div className={styles.actions}><button onClick={onClose}>{t('完成')}</button></div>
</>:tab==='personalization'?<>
<p className={styles.description}>{t('选择外观主题和强调色，设置会保存到这台设备。')}</p><div className={styles.section}><span className={styles.sectionTitle}>{t('主题')}</span><div className={styles.themeGrid}>{([['system','跟随系统'],['light','浅色'],['dark','深色']] as const).map(([v,label])=><button key={v} type="button" className={`${styles.themeOption}${theme===v?' '+styles.active:''}`} onClick={()=>applyTheme(v)} aria-pressed={theme===v}><span className={`${styles.themePreview} ${styles[v]}`}/><span>{t(label)}</span></button>)}</div></div>
<div className={styles.section}><span className={styles.sectionTitle}>{t('强调色')}</span><div className={styles.accentRow}>{([['blue','#2f6bff'],['purple','#8157e7'],['green','#2d9d78'],['orange','#d97706']] as const).map(([v,color])=><button key={v} type="button" className={`${styles.accentOption}${accent===v?' '+styles.activeAccent:''}`} style={{'--accent-color':color} as CSSProperties} onClick={()=>applyAccent(v)} aria-label={v+' accent'}/>)}</div></div><div className={styles.actions}><button onClick={onClose}>{t('完成')}</button></div>
</>:<>
<p className={styles.description}>{t('把 Key 存在本机浏览器里，请求由你的浏览器直连服务商。Cutie Boo 不上传任何数据。')}</p><div className={styles.presetRow}>{PRESETS.map(p=><button key={p.name} type="button" className={`${styles.chip}${form.baseUrl===p.baseUrl?' '+styles.chipActive:''}`} onClick={()=>{setForm(f=>({...f,baseUrl:p.baseUrl,model:p.model,apiKey:''}));setKeyDraft('');setKeyEditing(false);setSaveError('')}}>{p.name}</button>)}</div>
<label className={styles.field}><span>Base URL</span><input value={form.baseUrl} onChange={e=>setForm(f=>({...f,baseUrl:e.target.value}))} placeholder="https://api.deepseek.com/v1"/></label><label className={styles.field}><span>Model</span><input value={form.model} onChange={e=>setForm(f=>({...f,model:e.target.value}))} placeholder="deepseek-chat"/></label>
<label className={styles.field}><span>API Key</span><input type="password" name="spacethink-api-key-entry" value={keyDraft} readOnly={!keyEditing} onFocus={()=>setKeyEditing(true)} onChange={e=>setKeyDraft(e.target.value)} placeholder={t('输入服务商 API Key')} autoComplete="new-password" autoCapitalize="none" spellCheck={false}/><small className={styles.keyHint}>{form.apiKey?t('当前服务商已保存 Key；留空将保持原配置。切换服务商会清空 Key。'):t('尚未保存 API Key。配置完成后会自动发送刚才的问题。')}</small>{saveError&&<small role="alert" className={styles.error}>{t(saveError)}</small>}</label>
<div className={styles.actions}><button onClick={onClose}>{t('取消')}</button><button className={styles.primary} onClick={()=>{const saved=onSave({...form,apiKey:keyDraft.trim()||form.apiKey});if(saved===false)setSaveError('请输入 API Key 后再继续。');else setSaveError('')}}>{t('保存并继续')}</button></div>
</>}
</div></div>,document.body)
}
