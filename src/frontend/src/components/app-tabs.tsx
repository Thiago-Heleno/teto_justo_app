// eslint-disable-next-line import/no-unresolved
import { NativeTabs } from "expo-router/unstable-native-tabs";

import { BodyFont, Caldera } from "@/constants/theme";

export default function AppTabs() {
  return (
    <NativeTabs
      backgroundColor={Caldera.limestone}
      disableTransparentOnScrollEdge
      iconColor={{ default: Caldera.obsidian, selected: Caldera.obsidian }}
      indicatorColor={Caldera.ember}
      labelStyle={{
        default: { color: Caldera.obsidian, fontFamily: BodyFont.medium },
        selected: { color: Caldera.obsidian, fontFamily: BodyFont.medium },
      }}
      tabBarRespectsIMEInsets
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Início</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="nova-tarefa">
        <NativeTabs.Trigger.Label>Criar</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="plus.circle.fill" md="add_circle" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="tarefas">
        <NativeTabs.Trigger.Label>Tarefas</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="checklist" md="checklist" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="pontuacao">
        <NativeTabs.Trigger.Label>Pontuação</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="trophy.fill" md="emoji_events" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="perfil">
        <NativeTabs.Trigger.Label>Perfil</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.fill" md="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
