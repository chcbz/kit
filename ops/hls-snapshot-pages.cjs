'use strict';
const {before,after}=require('./hls-snapshot-controls.cjs');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const js=fs.readFileSync(path.join(__dirname,'../tools/bulk/hls-snapshot-local.js'));
const script='snapshot-'+crypto.createHash('sha256').update(js).digest('hex').slice(0,12)+'.js';
const pages={
 'hls-live-media-sequence-advance':[
  'sequence','before','Compare EXT-X-MEDIA-SEQUENCE in two live M3U8 files',
  'Open two saved HLS playlists locally. Count removed segments by matching the overlapping URIs and check the new media sequence without fetching video.',
  'Why should 941 advance to 944, not 943?',
  'In the sample, A contains a, b, c, d, e. B starts with d, e and adds f, g, h. Three segments left the head, so the first number should be 941 + 3 = 944. B declares 943. Count removed segments, not how many files were downloaded. <a href="/tools/hls-discontinuity-anchor-readback/">Check the discontinuity counter at d.ts separately</a>.'],
 'hls-discontinuity-anchor-readback':[
  'cut','baseA','HLS discontinuity sequence checker for two M3U8 snapshots',
  'Compare the discontinuity number of a shared segment before and after a live playlist update. Check whether removed discontinuity tags changed its number.',
  'Which discontinuity number belongs to d.ts?',
  'The sample matches d.ts in both snapshots. A starts at 2 and has three preceding discontinuities: 2 + 3 = 5. B starts at 4 with no preceding tags. The number changed even though the segment name stayed the same. This is independent of the <a href="/tools/hls-live-media-sequence-advance/">media sequence count</a>.'],
 'hls-live-window-removal-budget':[
  'window','target','HLS live window calculator: how many segments can I remove?',
  'Read EXTINF and TARGETDURATION from a saved live M3U8 file. Calculate the leading segments that can be removed while retaining three target durations.',
  'Why can only two segments leave this window?',
  'The sample has 29.980 seconds. The minimum is 3 × 6 = 18 seconds. Removing 5.980 and 6.000 leaves exactly 18. Removing another 6 would leave 12. This assumes no new segments are added. For a real refresh, <a href="/tools/hls-live-media-sequence-advance/">compare the two snapshots instead</a>.'],
 'hls-program-date-time-anchor-drift':[
  'clock','first','Compare HLS EXT-X-PROGRAM-DATE-TIME with elapsed media time',
  'Read the first and last explicit time anchors in a continuous HLS interval. Normalize UTC offsets and compare with an independent elapsed media time.',
  'Is 10:00 +0200 later than 08:00 UTC?',
  'They represent the same clock time. In the sample, the first anchor is 10:00:00 +0200 and the last is 08:00:12.040 UTC. Enter 12.000 seconds as the fictional independent measurement. The clock leads by 40 ms. A difference alone does not establish a playback error.'],
 'hls-vod-target-duration-review':[
  'vod','src','HLS target duration checker: compare EXTINF in a VOD M3U8',
  'Open a finished M3U8 locally. Find EXTINF lines that exceed EXT-X-TARGETDURATION after rounding, with segment counts and total declared duration.',
  'Why does 4.490 pass while 4.500 is flagged?',
  'The example declares a target of 4 seconds. This worksheet rounds positive half seconds up: 4.490 becomes 4, while 4.500 becomes 5. Check the individual line, not the 12.19-second total. For a sliding playlist without ENDLIST, <a href="/tools/hls-live-window-removal-budget/">check the retained live window</a>.'],
 'hls-implicit-byte-range-review':[
  'vod','src','HLS EXT-X-BYTERANGE checker: resolve missing byte offsets',
  'Open a closed M3U8 locally. Trace explicit and implicit byte ranges and flag a missing offset when the previous range belongs to a different URI.',
  'Can an omitted byte offset carry over to a new URI?',
  'In the sample, 100@0 covers bytes 0–99 of a.ts. The next 120 bytes of a.ts start at 100 and end at 219. The last range of 50 belongs to b.ts, so its offset cannot be inferred from a.ts. Check the source index rather than assuming 220 or zero.']
};
function picker(id,key){
 const row=pages[id];
 if(!row||row[1]!==key)return '';
 const mode=row[0],pair=mode==='sequence'||mode==='cut';
 const accept=' type="file" accept=".m3u8,.m3u,text/plain" disabled';
 const link=(name,label)=>'<a href="fictional-'+name+'.m3u8" download>'+label+'</a>';
 if(mode==='vod')return '<div id="snapshot-import"><label for="snapshot-vod">Open a local UTF-8 media playlist</label><input id="snapshot-vod" data-kit-text-file data-kit-tsv-field="src"'+accept+'><p>'+link('closed','Download the example M3U8')+'. Text only, not playable. No segment requests.</p></div>';
 return '<div id="snapshot-import"><label for="snapshot-a">'+(pair?'A: older M3U8':'Open a live M3U8 locally')+'</label><input id="snapshot-a" data-mode="'+mode+'"'+accept+'>'+
 (pair?'<label for="snapshot-b">B: newer M3U8</label><input id="snapshot-b"'+accept+'>':'')+
 '<p role="status" id="snapshot-status"></p><p>Up to 1,000 full segments per file. No ENDLIST, byte ranges or low-latency parts. Files replace the fields below. No uploads or segment requests.</p><p>'+
 (pair?'Use adjacent snapshots of the same variant. Alignment requires a unique, exact URI overlap. Reused names can hide changed content. '+link('before','Example A')+' · '+link('after','Example B'):
 link(mode==='clock'?'after':'before','Download the example M3U8'))+'. Fictional text only, not playable.</p><script defer src="'+script+'"></script></div>';
}
function artifacts(t,out){
 const row=pages[t.id];if(!row)return;
 const base='tools/'+t.id+'/',mode=row[0];
 if(mode==='vod'){out.set(base+'fictional-closed.m3u8',t.fields[0][2]+'\n');return;}
 out.set(base+script,js);
 if(mode!=='clock')out.set(base+'fictional-before.m3u8',before);
 if(mode!=='window')out.set(base+'fictional-after.m3u8',after);
}
module.exports={picker,artifacts,seo:Object.fromEntries(Object.entries(pages).map(([id,r])=>[id,r.slice(2,4)])),
 note:id=>pages[id]?'<section id="snapshot-case"><h2>'+pages[id][4]+'</h2><p>'+pages[id][5]+'</p></section>':''};
