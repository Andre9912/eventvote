import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable,
  SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import EventDetail from './components/EventDetail';

type EventRow = {
  id: string; title: string; description: string | null; category: string | null;
  status: string; created_at: string;
  event_plans?: { event_date: string | null; start_time: string | null; place_name: string | null }[] | null;
  event_members?: { user_id: string; role: string; status: string; archived_at?: string | null }[] | null;
};

const C = { ink: '#17152B', muted: '#77758C', purple: '#7163E8', purpleDark: '#5D50D4', lilac: '#F1EFFF', bg: '#F7F7FC', line: '#EAE9F2', white: '#FFFFFF', green: '#278A68' };

function Button({ title, onPress, secondary, disabled }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.button, secondary && styles.buttonSecondary, disabled && styles.buttonDisabled, pressed && styles.pressed]}><Text style={[styles.buttonText, secondary && styles.buttonTextSecondary]}>{title}</Text></Pressable>;
}
function Field({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType, autoCapitalize = 'none', multiline }: {
  label: string; value: string; onChangeText: (v: string) => void; placeholder: string;
  secureTextEntry?: boolean; keyboardType?: 'default' | 'email-address'; autoCapitalize?: 'none' | 'words'; multiline?: boolean;
}) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#A6A4B5" secureTextEntry={secureTextEntry} keyboardType={keyboardType} autoCapitalize={autoCapitalize} autoCorrect={false} multiline={multiline} style={[styles.input, multiline && styles.textArea]} /></View>;
}
function Brand() {
  return <View style={styles.brandRow}><View style={styles.brandMark}><Text style={styles.brandMarkText}>EV</Text></View><Text style={styles.brandName}>event<Text style={styles.brandAccent}>vote</Text></Text></View>;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<EventRow | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const [eventCategory, setEventCategory] = useState('Встреча');
  const [tab, setTab] = useState<'active' | 'archive'>('active');

  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) Alert.alert('Ошибка авторизации', error.message);
      setSession(data.session); setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => { if (session) void loadEvents(); else setEvents([]); }, [session]);

  const visibleEvents = useMemo(() => events.filter((event) => {
    const membership = event.event_members?.find((member) => member.user_id === session?.user.id);
    const archived = Boolean(membership?.archived_at);
    return tab === 'archive' ? archived : !archived;
  }), [events, session, tab]);

  async function loadEvents() {
    setRefreshing(true);
    const { data, error } = await supabase.from('events')
      .select('id,title,description,category,status,created_at,event_plans(event_date,start_time,place_name),event_members(user_id,role,status,archived_at)')
      .order('created_at', { ascending: false });
    if (error) Alert.alert('Не удалось загрузить события', error.message);
    else setEvents((data ?? []) as EventRow[]);
    setRefreshing(false);
  }

  async function submitAuth() {
    if (!email.trim() || password.length < 8 || (authMode === 'signup' && !displayName.trim())) {
      Alert.alert('Проверьте данные', 'Укажите имя (для регистрации), почту и пароль не короче 8 символов.'); return;
    }
    setBusy(true);
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { display_name: displayName.trim() } } });
        if (error) throw error;
        if (!data.session) { Alert.alert('Проверьте почту', 'Мы отправили письмо для подтверждения регистрации. После подтверждения войдите в аккаунт.'); setAuthMode('login'); }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (error) { Alert.alert('Не удалось продолжить', error instanceof Error ? error.message : 'Неизвестная ошибка'); }
    finally { setBusy(false); }
  }

  async function createEvent() {
    if (!eventTitle.trim()) { Alert.alert('Добавьте название', 'Например: «Вечер настольных игр».'); return; }
    setBusy(true);
    try {
      const { error } = await supabase.from('events').insert({ creator_id: session!.user.id, title: eventTitle.trim(), description: eventDescription.trim(), category: eventCategory });
      if (error) throw error;
      setEventTitle(''); setEventDescription(''); setShowCreate(false); await loadEvents();
    } catch (error) { Alert.alert('Не удалось создать событие', error instanceof Error ? error.message : 'Неизвестная ошибка'); }
    finally { setBusy(false); }
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) Alert.alert('Ошибка', error.message);
  }

  if (loading) return <SafeAreaView style={styles.center}><ActivityIndicator size="large" color={C.purple} /><Text style={styles.loadingText}>Загружаем EventVote</Text></SafeAreaView>;

  if (selectedEvent && session) return <EventDetail event={selectedEvent} userId={session.user.id} onBack={() => { setSelectedEvent(null); void loadEvents(); }} />;

  if (!session) return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={styles.authWrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.authContent} keyboardShouldPersistTaps="handled">
          <Brand />
          <View style={styles.authIntro}><Text style={styles.eyebrow}>ПЛАНИРУЙТЕ ВМЕСТЕ</Text><Text style={styles.heroTitle}>{authMode === 'signup' ? 'Добро пожаловать в EventVote' : 'С возвращением'}</Text><Text style={styles.subtitle}>Обсуждайте идеи, выбирайте варианты и договаривайтесь в одном месте.</Text></View>
          <View style={styles.formCard}>
            {authMode === 'signup' && <Field label="Ваше имя" value={displayName} onChangeText={setDisplayName} placeholder="Как к вам обращаться?" autoCapitalize="words" />}
            <Field label="Электронная почта" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" />
            <Field label="Пароль" value={password} onChangeText={setPassword} placeholder="Не менее 8 символов" secureTextEntry />
            <Button title={busy ? 'Подождите…' : authMode === 'signup' ? 'Создать аккаунт' : 'Войти'} onPress={() => void submitAuth()} disabled={busy} />
            <Pressable onPress={() => setAuthMode(authMode === 'signup' ? 'login' : 'signup')} style={styles.switchAuth}><Text style={styles.switchText}>{authMode === 'signup' ? 'Уже есть аккаунт? ' : 'Впервые в EventVote? '}<Text style={styles.switchLink}>{authMode === 'signup' ? 'Войти' : 'Создать аккаунт'}</Text></Text></Pressable>
          </View>
          <Text style={styles.footerNote}>Ваши события доступны только участникам группы.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.appHeader}><Brand /><Pressable onPress={() => void signOut()} style={styles.avatar}><Text style={styles.avatarText}>{(session.user.email?.[0] ?? 'U').toUpperCase()}</Text></Pressable></View>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <View style={styles.heroCard}><View style={styles.heroOrb} /><Text style={styles.eyebrow}>ВАШЕ ПРОСТРАНСТВО ДЛЯ ПЛАНОВ</Text><Text style={styles.homeTitle}>Мои события</Text><Text style={styles.subtitle}>Собирайте друзей, обсуждайте идеи и принимайте решения вместе.</Text><Button title="+  Создать событие" onPress={() => setShowCreate(true)} /></View>
        {showCreate && <View style={styles.formCard}><Text style={styles.cardTitle}>Новое событие</Text><Field label="Название" value={eventTitle} onChangeText={setEventTitle} placeholder="Например, вечер кино" autoCapitalize="words" /><Field label="Описание" value={eventDescription} onChangeText={setEventDescription} placeholder="Что планируем?" multiline /><Field label="Категория" value={eventCategory} onChangeText={setEventCategory} placeholder="Встреча" autoCapitalize="words" /><Button title={busy ? 'Создаём…' : 'Создать'} onPress={() => void createEvent()} disabled={busy} /><Button title="Отмена" onPress={() => setShowCreate(false)} secondary /></View>}
        <View style={styles.sectionHeader}><View><Text style={styles.sectionTitle}>Список событий</Text><Text style={styles.sectionHint}>{visibleEvents.length} в списке</Text></View><Pressable onPress={() => void loadEvents()}><Text style={styles.refresh}>{refreshing ? 'Обновление…' : 'Обновить'}</Text></Pressable></View>
        <View style={styles.segment}><Pressable onPress={() => setTab('active')} style={[styles.segmentItem, tab === 'active' && styles.segmentActive]}><Text style={[styles.segmentText, tab === 'active' && styles.segmentTextActive]}>Активные</Text></Pressable><Pressable onPress={() => setTab('archive')} style={[styles.segmentItem, tab === 'archive' && styles.segmentActive]}><Text style={[styles.segmentText, tab === 'archive' && styles.segmentTextActive]}>Архив</Text></Pressable></View>
        {refreshing && visibleEvents.length === 0 ? <ActivityIndicator color={C.purple} style={{ marginTop: 28 }} /> : visibleEvents.length === 0 ? (
          <View style={styles.emptyCard}><View style={styles.emptyIcon}><Text style={styles.emptyIconText}>✦</Text></View><Text style={styles.emptyTitle}>{tab === 'archive' ? 'Архив пока пуст' : 'Пока нет событий'}</Text><Text style={styles.emptyText}>{tab === 'archive' ? 'Архивированные события появятся здесь.' : 'Создайте первое событие и пригласите друзей.'}</Text></View>
        ) : visibleEvents.map((event) => {
          const plan = event.event_plans?.[0];
          const memberCount = event.event_members?.filter((m) => m.status === 'joined').length ?? 0;
          const date = plan?.event_date ? new Date(plan.event_date + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : 'Дата уточняется';
          return <Pressable key={event.id} onPress={() => setSelectedEvent(event)} style={styles.eventCard}><View style={styles.eventTop}><View style={styles.dateBadge}><Text style={styles.dateText}>EV</Text></View><Text style={styles.status}>{event.status === 'confirmed' ? 'План утверждён' : 'Планирование'}</Text></View><Text style={styles.eventTitle}>{event.title}</Text><Text style={styles.eventMeta}>{date}{plan?.start_time ? ' · ' + plan.start_time.slice(0, 5) : ''}</Text><Text style={styles.eventMeta}>{plan?.place_name || 'Место уточняется'} · {memberCount} участников</Text></View></Pressable>;
        })}
        <Text style={styles.bottomCaption}>EventVote · Планируйте встречи вместе</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }, loadingText: { marginTop: 12, color: C.muted, fontSize: 14 },
  authWrap: { flex: 1 }, authContent: { flexGrow: 1, padding: 24, paddingTop: 30, justifyContent: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 }, brandMark: { width: 38, height: 38, borderRadius: 13, backgroundColor: C.purple, alignItems: 'center', justifyContent: 'center' }, brandMarkText: { color: C.white, fontSize: 14, fontWeight: '900', letterSpacing: -1 }, brandName: { fontSize: 21, fontWeight: '800', letterSpacing: -1, color: C.ink }, brandAccent: { color: C.purple },
  authIntro: { marginTop: 48, marginBottom: 26 }, eyebrow: { color: C.purple, fontSize: 10, fontWeight: '800', letterSpacing: 1.8, marginBottom: 12 }, heroTitle: { fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -1.2, color: C.ink, maxWidth: 340 }, subtitle: { color: C.muted, fontSize: 14, lineHeight: 21, marginTop: 10 },
  formCard: { backgroundColor: C.white, borderRadius: 24, borderWidth: 1, borderColor: C.line, padding: 20, gap: 14, marginBottom: 18 }, field: { gap: 7 }, label: { color: C.ink, fontSize: 12, fontWeight: '700' }, input: { height: 50, borderRadius: 13, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, backgroundColor: '#FCFCFE', color: C.ink, fontSize: 14 }, textArea: { height: 88, paddingTop: 13, textAlignVertical: 'top' },
  button: { minHeight: 50, backgroundColor: C.purple, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 4 }, buttonSecondary: { backgroundColor: C.lilac }, buttonDisabled: { opacity: 0.55 }, buttonText: { color: C.white, fontSize: 14, fontWeight: '800' }, buttonTextSecondary: { color: C.purpleDark }, pressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
  switchAuth: { alignItems: 'center', paddingVertical: 8 }, switchText: { color: C.muted, fontSize: 13 }, switchLink: { color: C.purpleDark, fontWeight: '800' }, footerNote: { textAlign: 'center', color: C.muted, fontSize: 11, marginTop: 8 },
  appHeader: { minHeight: 64, paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: C.line }, avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.lilac, alignItems: 'center', justifyContent: 'center' }, avatarText: { color: C.purpleDark, fontWeight: '800' },
  page: { padding: 20, paddingBottom: 48 }, heroCard: { overflow: 'hidden', backgroundColor: '#F0EEFF', borderRadius: 26, padding: 22, borderWidth: 1, borderColor: '#E4E0FF', marginBottom: 24 }, heroOrb: { position: 'absolute', width: 180, height: 180, borderRadius: 90, backgroundColor: '#E2DDFF', right: -72, top: -90 }, homeTitle: { color: C.ink, fontSize: 31, fontWeight: '800', letterSpacing: -1.2 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }, sectionTitle: { fontSize: 20, fontWeight: '800', color: C.ink }, sectionHint: { fontSize: 12, color: C.muted, marginTop: 3 }, refresh: { color: C.purpleDark, fontWeight: '700', fontSize: 12 },
  segment: { flexDirection: 'row', padding: 4, borderRadius: 13, backgroundColor: '#ECEBF4', marginBottom: 14 }, segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10 }, segmentActive: { backgroundColor: C.white }, segmentText: { color: C.muted, fontWeight: '700', fontSize: 12 }, segmentTextActive: { color: C.purpleDark },
  emptyCard: { backgroundColor: C.white, borderRadius: 22, padding: 26, alignItems: 'center', borderWidth: 1, borderColor: C.line }, emptyIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: C.lilac, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }, emptyIconText: { color: C.purple, fontSize: 24 }, emptyTitle: { fontSize: 17, fontWeight: '800', color: C.ink }, emptyText: { color: C.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 7 },
  eventCard: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 20, padding: 18, marginBottom: 12 }, eventTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 }, dateBadge: { width: 38, height: 38, borderRadius: 13, backgroundColor: C.lilac, alignItems: 'center', justifyContent: 'center' }, dateText: { color: C.purpleDark, fontSize: 11, fontWeight: '900' }, status: { color: C.green, fontSize: 11, fontWeight: '700', marginLeft: 10 }, eventTitle: { fontSize: 17, color: C.ink, fontWeight: '800' }, eventMeta: { fontSize: 12, color: C.muted, marginTop: 7 }, cardTitle: { fontSize: 18, color: C.ink, fontWeight: '800' }, bottomCaption: { textAlign: 'center', color: '#A3A1B2', fontSize: 11, marginTop: 24 },
});
