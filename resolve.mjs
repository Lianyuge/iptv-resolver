import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFile,writeFile,rename} from 'node:fs/promises'
const run=promisify(execFile)
const source='https://raw.githubusercontent.com/Free-TV/IPTV/refs/heads/master/playlists/playlist_china.m3u8'
async function get(url){
 const {stdout}=await run('curl',['-q','-g','-fsSL','--proto','=http,https','--max-redirs','10','--connect-timeout','5','--max-time','15','--retry','1','--retry-all-errors','--max-filesize','2097152','-A','VLC/3.0.21','-w','\n%{url_effective}',url],{maxBuffer:3000000})
 const pos=stdout.lastIndexOf('\n')
 const body=stdout.slice(0,pos).trim()
 const final=stdout.slice(pos+1)
 if(!body.startsWith('#EXTM3U') || !/^https?:\/\/\S+$/.test(final)) throw Error('Invalid playlist')
 return {body,final}
}
const {body}=await get(source)
const lines=body.split(/\r?\n/)
const queue=lines.flatMap((s,i)=>/^https?:\/\//.test(s)?[i]:[])
const total=queue.length
if(!total || total!==lines.filter(s=>s.startsWith('#EXTINF:')).length) throw Error('Incomplete source')
const old=new Map(JSON.parse(await readFile('cache.json','utf8').catch(()=> '[]')))
const cache=new Map()
let ok=0,changed=0
async function worker(){
 while(queue.length){
  const i=queue.shift(), url=lines[i]
  try{
   const result=await get(url)
   if(!result.body.includes('#EXT-X-')) throw Error()
   lines[i]=result.final
   ok++
   if(lines[i]!==url) changed++
  }catch{
   lines[i]=old.get(url)??url
   console.log('Fallback:',lines[i-1].split(',').at(-1))
  }
  cache.set(url,lines[i])
 }
}
await Promise.all(Array.from({length:4},worker))
console.log({total,ok,changed,fallback:total-ok})
if(!ok) throw Error('No HLS manifests validated')
for(const [name,data] of [['playlist.m3u8',lines.join('\n')],['cache.json',JSON.stringify([...cache].sort(),null,2)]]){
 await writeFile(name+'.tmp',data+'\n')
 await rename(name+'.tmp',name)
}

