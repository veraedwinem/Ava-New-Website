import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVideos, recentFive, PLAYLISTS } from '../src/lib/youtube.ts';
test('playlist videos preserve membership, decode titles and select five unique newest publications',()=>{
 const entry=(id,date)=>`<entry><yt:videoId>${id}</yt:videoId><yt:channelId>guest-channel</yt:channelId><title>Fe &amp; comunidad &#8212; AVA</title><published>${date}</published></entry>`;
 const xml=Array.from({length:7},(_,i)=>entry(String(i).repeat(11),`2026-01-0${i+1}`)).join('');
 const videos=parseVideos(xml,null);
 assert.equal(videos.length,7);
 assert.equal(videos[0].title,'Fe & comunidad — AVA');
 assert.deepEqual(recentFive([...videos,...videos]).map(v=>v.id),['66666666666','55555555555','44444444444','33333333333','22222222222']);
 assert.equal(PLAYLISTS.pastoral,'PLxnZIeiBlkVjtoFFJNCeAJLj3h1dkdjTi');
 assert.equal(PLAYLISTS.masterclass,'PLxnZIeiBlkVhnf2ze4iObbHMWFZmQVLv2');
});
