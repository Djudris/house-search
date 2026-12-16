export function channelsFromEnv(env){
  const channels=[];
  if(env.DISCORD_WEBHOOK_URL){const url=new URL(env.DISCORD_WEBHOOK_URL);if(url.protocol!=='https:'||!['discord.com','discordapp.com'].includes(url.hostname)||!url.pathname.startsWith('/api/webhooks/'))throw Error('Invalid Discord webhook URL');channels.push({name:'discord',url:url.href})}
  if(env.TELEGRAM_BOT_TOKEN||env.TELEGRAM_CHAT_ID){if(!env.TELEGRAM_BOT_TOKEN||!env.TELEGRAM_CHAT_ID)throw Error('Both Telegram secrets are required');channels.push({name:'telegram',token:env.TELEGRAM_BOT_TOKEN,chatId:env.TELEGRAM_CHAT_ID})}
  return channels;
}
export function messageFor(listing){
  return `${listing.type==='flats'||listing.rooms?'Flat':'House'} · ${listing.price.toLocaleString('en-IE')} €\n${listing.regionName} · ${listing.location}\n${listing.rooms?listing.rooms+' rooms · ':''}${listing.area?listing.area+' m²':''}${listing.building?' · '+listing.building:''}\n${listing.title.slice(0,200)}\n${listing.url}`;
}
export async function sendBatch(channel,listings,fetchFn=fetch){
  const content='New matching properties\n\n'+listings.map(messageFor).join('\n\n');
  const url=channel.name==='discord'?channel.url+(channel.url.includes('?')?'&':'?')+'wait=true':`https://api.telegram.org/bot${channel.token}/sendMessage`;
  const body=channel.name==='discord'?{content,allowed_mentions:{parse:[]}}:{chat_id:channel.chatId,text:content,link_preview_options:{is_disabled:true}};
  let response;
  try{response=await fetchFn(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)})}catch{throw Error(`${channel.name}: delivery connection failed`)}
  if(!response.ok)throw Error(`${channel.name}: delivery returned HTTP ${response.status}`);
  if(channel.name==='telegram'){const result=await response.json();if(!result.ok)throw Error('telegram: delivery was not accepted')}
}
// State is separate for each destination. New channels baseline against the previous
// snapshot, rather than announcing every existing property on activation.
export async function notify({current,previous,state={},channels,send=sendBatch}){
  state.channels??={};const failures=[];let delivered=0;
  const unique=[...new Map(current.map(x=>[x.id,x])).values()];
  for(const channel of channels){
    const seen=new Set(state.channels[channel.name]?.seen||previous.map(x=>x.id));
    const pending=unique.filter(x=>!seen.has(x.id));
    for(let i=0;i<pending.length;i+=3){const batch=pending.slice(i,i+3);
      try{await send(channel,batch);for(const item of batch)seen.add(item.id);delivered+=batch.length;}
      catch(error){failures.push(error.message);break;}
    }
    state.channels[channel.name]={seen:[...seen]};
  }
  return {state,failures,delivered};
}
