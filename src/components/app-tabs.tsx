import { NativeTabs } from 'expo-router/native-tabs';

import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/i18n';
import { fontFamilies } from '@/theme/fonts';

const AppTabs = () => {
  const theme = useTheme();
  const { t } = useTranslation('common');

  return (
    <NativeTabs
      backgroundColor={theme.nav}
      indicatorColor={theme.muted}
      iconColor={{ default: theme.navForeground, selected: theme.primary }}
      labelStyle={{
        selected: { color: theme.primary, fontFamily: fontFamilies.bold, fontSize: 12 },
        default: { color: theme.navForeground, fontFamily: fontFamilies.regular, fontSize: 12 },
      }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{t('navigation.home')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/home.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>{t('navigation.profile')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/explore.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
};

export default AppTabs;
