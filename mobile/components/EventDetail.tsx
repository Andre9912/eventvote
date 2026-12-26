import React, { useEffect, useState } from 'react';
import { Alert, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View, ActivityIndicator } from 'react-native';
import { supabase } from '../lib/supabase';

type Props = { event: any; userId: string; onBack: () => void };
type Tab = 'overview' | 'chat' | 'polls' | 'members';
const purple = '#7163E8';
const ink = '#17152B';
const muted = '#77758C';
const line = '#EAE9F2';
const card = { backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: line, padding: 16, marginBottom: 12 } as const;

export default function EventDetail({ event, userId, onBack }: Props) {
  const [tab, setTab] = useState<Tab>('overview');
  const [messages, setMessages] = useState<any[]>([]);
  const [polls, setPolls] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [message, setMessage] = useState('');
  const [pollTitle, setPollTitle] = useState('');
  const [pollOptions, setPollOptions] = useState('');
  const [busy, setBusy] = useState(false);
  const plan = Array.isArray(event.event_plans) ? event.event_plans[0] : event.event_plans;

  async function load() {
    setBusy(true);
    try {
      const [m, p, u] = await Promise.all([
        supabase.from('messages').select('id,content,sender_id,created_at,deleted_at,profiles!messages_sender_id_fkey(display_name)').eq('event_id', event.id).is('deleted_at', null).order('created_at', { ascending: true }).limit(100),
        supabase.from('polls').select('id,title,kind,status,multiple_choice,poll_options(id,label,position),poll_votes(id,option_id,user_id)').eq('event_id', event.id).order('created_at', { ascending: false }),
        supabase.from('event_members').select('user_id,role,status,profiles(display_name)').eq('event_id', event.id).eq('status', 'joined'),
      ]);
      if (m.error) throw m.error; if (p.error) throw p.error; if (u.error) throw u.error;
      setMessages(m.data ?? []); setPolls(p.data ?? []); setMembers(u.data ?? []);
    } catch (e) { Alert.alert('Не удалось загрузить событие', e instanceof Error ? e.message : 'Ошибка'); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, [event.id]);

  async function sendMessage() {
    const text = message.trim(); if (!text) return;
    const { error } = await supabase.from('messages').insert({ event_id: event.id, sender_id: userId, content: text });
    if (error) { Alert.alert('Сообщение не отправлено', error.message); return; }
    setMessage(''); await load();
  }
  async function vote(pollId: string, optionId: string, multiple: boolean) {
    const poll = polls.find(x => x.id === pollId);
    const mine = poll?.poll_votes?.find((x: any) => x.user_id === userId && x.option_id === optionId);
    if (mine) {
      const { error } = await supabase.from('poll_votes').delete().eq('id', mine.id);
      if (error) Alert.alert('Ошибка', error.message);
    } else {
      if (!multiple) { const { error } = await supabase.from('poll_votes').delete().eq('poll_id', pollId).eq('user_id', userId); if (error) { Alert.alert('Ошибка', error.message); return; } }
      const { error } = await supabase.from('poll_votes').insert({ poll_id: pollId, option_id: optionId, user_id: userId });
      if (error) { Alert.alert('Не удалось проголосовать', error.message); return; }
    }
    await load();
  }
  async function createPoll() {
    const title = pollTitle.trim(), options = pollOptions.split('\n').map(x => x.trim()).filter(Boolean);
    if (!title || options.length < 2) { Alert.alert('Нужно больше данных', 'Укажи вопрос и минимум два варианта, каждый с новой строки.'); return; }
    const { data, error } = await supabase.from('polls').insert({ event_id: event.id, created_by: userId, title, kind: 'custom', multiple_choice: false }).select('id').single();
    if (error) { Alert.alert('Не удалось создать голосование', error.message); return; }
    const { error: optionError } = await supabase.from('poll_options').insert(options.slice(0, 12).map((label, position) => ({ poll_id: data.id, label, position })));
    if (optionError) { Alert.alert('Не удалось добавить варианты', optionError.message); return; }
    setPollTitle(''); setPollOptions(''); await load();
  }

  return <SafeAreaView style={s.safe}>
    <View style={s.header}><Pressable onPress={onBack}><Text style={s.back}>‹  События</Text></Pressable><Text style={s.brand}>event<Text style={{ color: purple }}>vote</Text></Text></View>
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <View style={s.hero}><Text style={s.eyebrow}>СОБЫТИЕ</Text><Text style={s.title}>{event.title}</Text><Text style={s.desc}>{event.description || 'Обсуждайте детали и решайте вместе.'}</Text><Text style={s.meta}>{plan?.event_date || 'Дата не выбрана'}{plan?.start_time ? ' · ' + plan.start_time.slice(0,5) : ''}</Text></View>
      <View style={s.tabs}>{(['overview','chat','polls','members'] as Tab[]).map(t => <Pressable key={t} onPress={() => setTab(t)} style={[s.tab, tab === t && s.tabActive]}><Text style={[s.tabText, tab === t && s.tabTextActive]}>{t==='overview'?'Обзор':t==='chat'?'Чат':t==='polls'?'Голосования':'Участники'}</Text></Pressable>)}</View>
      {busy && <ActivityIndicator color={purple} />}
      {tab === 'overview' && <View style={card}><Text style={s.cardTitle}>План встречи</Text><Text style={s.info}>📅  {plan?.event_date || 'Дата уточняется'}</Text><Text style={s.info}>🕒  {plan?.start_time?.slice(0,5) || 'Время уточняется'}</Text><Text style={s.info}>📍  {plan?.place_name || 'Место не выбрано'}</Text><Text style={s.info}>💳  {plan?.budget_per_person != null ? plan.budget_per_person + ' ₽ на человека' : 'Бюджет не определён'}</Text><Text style={s.small}>Изменять план можно в веб-версии. Мобильное редактирование добавим следующим этапом.</Text></View>}
      {tab === 'chat' && <View style={card}><Text style={s.cardTitle}>Обсуждение</Text>{messages.length===0?<Text style={s.small}>Пока нет сообщений. Начни обсуждение.</Text>:messages.map(m=><View key={m.id} style={s.message}><Text style={s.messageName}>{m.sender_id===userId?'Ты':m.profiles?.display_name||'Участник'}</Text><Text style={s.info}>{m.content}</Text><Text style={s.small}>{new Date(m.created_at).toLocaleString('ru-RU')}</Text></View>)}<TextInput value={message} onChangeText={setMessage} placeholder="Написать сообщение…" multiline style={s.input}/><Pressable style={s.button} onPress={()=>void sendMessage()}><Text style={s.buttonText}>Отправить</Text></Pressable></View>}
      {tab === 'polls' && <><View style={card}><Text style={s.cardTitle}>Создать голосование</Text><TextInput value={pollTitle} onChangeText={setPollTitle} placeholder="Что нужно решить?" style={s.input}/><TextInput value={pollOptions} onChangeText={setPollOptions} placeholder={'Варианты, каждый с новой строки\nПятница\nСуббота'} multiline style={[s.input,{height:100,textAlignVertical:'top'}]}/><Pressable style={s.button} onPress={()=>void createPoll()}><Text style={s.buttonText}>Создать опрос</Text></Pressable></View>{polls.map(p=><View key={p.id} style={card}><Text style={s.cardTitle}>{p.title}</Text><Text style={s.small}>{p.status==='open'?'Открыто':'Завершено'}</Text>{(p.poll_options||[]).map((o:any)=><Pressable key={o.id} onPress={()=>void vote(p.id,o.id,p.multiple_choice)} style={s.option}><Text style={s.info}>{o.label}</Text><Text style={s.small}>{p.poll_votes?.filter((v:any)=>v.option_id===o.id).length||0} голосов {p.poll_votes?.some((v:any)=>v.user_id===userId&&v.option_id===o.id)?' · Твой выбор':''}</Text></Pressable>)}</View>)}</>}
      {tab === 'members' && <View style={card}><Text style={s.cardTitle}>Участники · {members.length}</Text>{members.map(m=><View key={m.user_id} style={s.member}><Text style={s.info}>{m.profiles?.display_name||'Участник'}</Text><Text style={s.small}>{m.role==='organizer'?'Организатор':'Участник'}</Text></View>)}</View>}
    </ScrollView>
  </SafeAreaView>;
}
const s = StyleSheet.create({safe:{flex:1,backgroundColor:'#F7F7FC'},header:{height:58,backgroundColor:'#fff',borderBottomWidth:1,borderBottomColor:line,paddingHorizontal:18,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},back:{color:purple,fontWeight:'700'},brand:{fontSize:20,fontWeight:'800',color:ink},page:{padding:18,paddingBottom:40},hero:{backgroundColor:'#F0EEFF',borderRadius:22,padding:20,marginBottom:16},eyebrow:{fontSize:10,fontWeight:'800',letterSpacing:1.5,color:purple},title:{fontSize:28,fontWeight:'800',color:ink,marginTop:8},desc:{fontSize:13,color:muted,marginTop:8},meta:{fontSize:12,color:purple,fontWeight:'700',marginTop:12},tabs:{flexDirection:'row',backgroundColor:'#ECEBF4',borderRadius:12,padding:4,marginBottom:14},tab:{flex:1,paddingVertical:9,alignItems:'center',borderRadius:9},tabActive:{backgroundColor:'#fff'},tabText:{fontSize:11,color:muted,fontWeight:'700'},tabTextActive:{color:purple},cardTitle:{fontSize:17,fontWeight:'800',color:ink,marginBottom:12},info:{fontSize:13,color:ink,marginVertical:5},small:{fontSize:11,color:muted,marginTop:5},message:{paddingVertical:10,borderBottomWidth:1,borderBottomColor:line},messageName:{fontSize:12,color:purple,fontWeight:'800'},input:{borderWidth:1,borderColor:line,borderRadius:12,paddingHorizontal:12,paddingVertical:11,color:ink,backgroundColor:'#FCFCFE',marginTop:10},button:{backgroundColor:purple,padding:14,borderRadius:12,alignItems:'center',marginTop:10},buttonText:{color:'#fff',fontWeight:'800'},option:{borderWidth:1,borderColor:line,borderRadius:12,padding:12,marginTop:8},member:{paddingVertical:10,borderBottomWidth:1,borderBottomColor:line}});
