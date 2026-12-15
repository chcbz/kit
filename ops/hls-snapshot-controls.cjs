'use strict';
// Non-playable snapshots, with two deliberately inconsistent sequence counters.
const head='#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:6\n';
const segment=(name,seconds='6.000')=>'#EXTINF:'+seconds+',\n'+name+'.ts\n';
const cut='#EXT-X-DISCONTINUITY\n';
const anchor='#EXT-X-PROGRAM-DATE-TIME:2026-12-04T10:00:00.000+0200\n';
const before=head+'#EXT-X-MEDIA-SEQUENCE:941\n#EXT-X-DISCONTINUITY-SEQUENCE:2\n'+
 segment('a','5.980')+cut+segment('b')+cut+segment('c')+cut+anchor+segment('d')+segment('e');
const after=head+'#EXT-X-MEDIA-SEQUENCE:943\n#EXT-X-DISCONTINUITY-SEQUENCE:4\n'+
 anchor+segment('d')+segment('e')+'#EXT-X-PROGRAM-DATE-TIME:2026-12-04T08:00:12.040Z\n'+segment('f')+segment('g')+segment('h');
module.exports={before,after};
