import 'react-native-gesture-handler';
import React from 'react';
import {
  StyleSheet,
  Platform,
} from 'react-native';

import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createDrawerNavigator } from '@react-navigation/drawer';

/* ===== SCREENS ===== */
import WelcomeScreen from '@/src/screens/Welcome';
import HomeScreen from '@/src/screens/Home';
import RoleSelectionScreen from '@/src/screens/RoleSelection';
import OnboardingScreen from '@/src/screens/Onboarding';
import AddPropertyScreen from '@/src/screens/AddProperty';
import LoginScreen from '@/src/components/login/Login';
import RegisterScreen from '@/src/screens/register';
import ForgotPasswordEmailScreen from '@/src/screens/ForgotPasswordEmail';
import ForgotPasswordOtpScreen from '@/src/screens/ForgotPasswordOtp';
import ForgotPasswordResetScreen from '@/src/screens/ForgotPasswordReset';
import DashboardScreen from '@/src/screens/Dashboard';
import Sidebar from '@/src/components/Sidebar';
import ClientSidebar from '@/src/components/ClientSidebar';
import ProfileSettingScreen from '@/src/screens/ProfileSetting';
import NotificationScreen from '@/src/screens/Notification';
import MissedCallScreen from '@/src/screens/MissedCall';
import SiteVisitScreen from '@/src/screens/SiteVisit';
import InventoriesScreen from '@/src/screens/Inventories';
import InventriesDetailsScreen from '@/src/screens/InventoriesDetails';
import OpenTaskScreen from '@/src/screens/OpenTask';
import LeadsScreen from '@/src/screens/Leads';
import DealsScreen from '@/src/screens/Deals'; // New
import ConfirmUnitScreen from '@/src/screens/ConfirmUnit';
import CreateLeadScreen from '@/src/screens/CreateLead';
import LeadDetailsScreen from '@/src/screens/LeadDetails';
import DealDetailsScreen from '@/src/screens/DealDetails'; // New
import CreateTaskScreen from '@/src/screens/CreateTask';
import TeamManagementScreen from '@/src/screens/TeamManagement';
import SearchPropertiesScreen from '@/src/screens/SearchProperties';
import SavedPropertiesScreen from '@/src/screens/SavedProperties';
import InquiriesScreen from '@/src/screens/Inquiries';
import EditProfileScreen from '@/src/screens/EditProfile';
import ChatDetailScreen from '@/src/screens/ChatDetail';
import MyListingsScreen from '@/src/screens/MyListings';
import PropertyDetailsScreen from '@/src/screens/PropertyDetails';
import SupportHelpScreen from '@/src/screens/SupportHelp';
import FeedbackScreen from '@/src/screens/Feedback';
import SubscriptionPlansScreen from '@/src/screens/SubscriptionPlans';
import CheckoutScreen from '@/src/screens/Checkout';
import PerformanceAnalyticsScreen from '@/src/screens/PerformanceAnalytics';
import TransactionHistoryScreen from '@/src/screens/TransactionHistory';
import PaymentRequestsScreen from '@/src/screens/PaymentRequests';
import PayoutSettingsScreen from '@/src/screens/PayoutSettings';

/* ===== HRMS SCREENS ===== */
import HrmsDashboardScreen from '@/src/screens/hrms/HrmsDashboard';
import AttendanceScreen from '@/src/screens/hrms/AttendanceScreen';
import LeavesScreen from '@/src/screens/hrms/LeavesScreen';
import PerformanceScreen from '@/src/screens/hrms/PerformanceScreen';
import HrmsTasksScreen from '@/src/screens/hrms/HrmsTasksScreen';
import DocumentsScreen from '@/src/screens/hrms/DocumentsScreen';
import PayslipsScreen from '@/src/screens/hrms/PayslipsScreen';
import TeamHrmsScreen from '@/src/screens/hrms/TeamHrmsScreen';

/* ===== WEB INPUT FOCUS FIX ===== */
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = `
    input:focus, textarea:focus, select:focus {
      outline: none;
    }
  `;
  document.head.appendChild(style);
}

/* ===== TYPES ===== */
type DealTabId = 'all' | 'won' | 'lost' | 'reopen' | 'unitRelease';

type RootStackParamList = {
  welcome: undefined;
  home: undefined;
  roleSelection: undefined;
  onboarding: { role: 'owner' | 'buyer' };
  addProperty: undefined;
  login: undefined;
  register: { agentStatus?: 'independent' | 'channel' } | undefined;
  forgotEmail: undefined;
  forgotOtp: undefined;
  forgotReset: undefined;
  dashboard: undefined;
  profile: undefined;
  notification: undefined;
  missedCall: undefined;
  siteVisit: undefined;
  inventories: undefined;
  inventriesDetails: { title: string } | undefined;
  openTask: { leadId?: string; leadName?: string; taskStatus?: 'Open' | 'Closed' } | undefined;
  closedTask: { leadId?: string; leadName?: string; taskStatus?: 'Open' | 'Closed' } | undefined;
  leads: { filter?: string } | undefined;
  deals: { initialTab?: DealTabId } | undefined;
  wonDeals: { initialTab?: DealTabId } | undefined;
  lostDeals: { initialTab?: DealTabId } | undefined;
  reopenRequests: { initialTab?: DealTabId } | undefined;
  unitReleaseRequests: { initialTab?: DealTabId } | undefined;
  confirmUnit: { unitId: string; unitUserId: string } | undefined;
  createLead: undefined;
  leadDetails: { lead: any };
  dealDetails: { lead: any }; // New
  createTask: { type?: 'Call' | 'Meeting' | 'Email' | null } | undefined;
  teamManagement: undefined;
  searchProperties: undefined;
  savedProperties: undefined;
  inquiries: undefined;
  editProfile: undefined;
  chatDetail: { id: string; name: string; avatar: string };
  myListings: undefined;
  propertyDetails: { property: any };
  supportHelp: undefined;
  feedback: undefined;
  subscriptionPlans: undefined;
  checkout: { plan: any };
  performanceAnalytics: undefined;
  transactionHistory: undefined;
  paymentRequests: undefined;
  payoutSettings: undefined;
  hrmsDashboard: undefined;
  hrmsAttendance: undefined;
  hrmsLeaves: undefined;
  hrmsPerformance: undefined;
  hrmsTasks: undefined;
  hrmsDocuments: undefined;
  hrmsPayslips: undefined;
  hrmsTeam: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Drawer = createDrawerNavigator();

/* ===== DRAWER ===== */
function DrawerNavigator() {
  return (
    <Drawer.Navigator
      initialRouteName="dashboardContent"
      drawerContent={(props: any) => <Sidebar {...props} />}
      screenOptions={{
        headerShown: false,
        drawerType: 'front',
        overlayColor: 'rgba(0,0,0,0.5)',
        drawerStyle: { width: '80%' }
      }}
    >
      <Drawer.Screen name="dashboardContent" component={DashboardScreen} />
    </Drawer.Navigator>
  );
}

/* ===== CLIENT DRAWER ===== */
function ClientDrawerNavigator() {
  return (
    <Drawer.Navigator
      initialRouteName="homeContent"
      drawerContent={(props: any) => <ClientSidebar {...props} />}
      screenOptions={{
        headerShown: false,
        drawerType: 'front',
        overlayColor: 'rgba(0,0,0,0.5)',
        drawerStyle: { width: '80%' }
      }}
    >
      <Drawer.Screen name="homeContent" component={HomeScreen} />
    </Drawer.Navigator>
  );
}

/* ===== ROUTE WRAPPERS ===== */

function LoginRoute({ navigation }: any) {
  return (
    <LoginScreen
      onRegister={() => navigation.navigate('roleSelection')}
      onForgotPassword={() => navigation.navigate('forgotEmail')}
      onTryFirst={() => navigation.navigate('home')}
      onNewUserOnboarding={(user: any) => {
        console.log('[App] New user detected - navigating to role selection');
        console.log('[App] Passing user data:', { name: user?.name, email: user?.email, id: user?.id });
        navigation.navigate('roleSelection', { userData: user });
      }}
      onLogin={(user: any) => {
        if (user && (user.role === 'owner' || user.role === 'buyer')) {
          navigation.replace('home');
        } else {
          navigation.replace('dashboard');
        }
      }}
    />
  );
}

function RegisterRoute({ navigation, route }: any) {
  return (
    <RegisterScreen
      onBack={() => navigation.goBack()}
      onLogin={() => navigation.navigate('login')}
      onSignupSuccess={() => {
        navigation.navigate('login');
        console.log('[App] Signup success, navigating to Login');
      }}
      agentStatus={route.params?.agentStatus}
      userData={route.params?.userData}
    />
  );
}

function ForgotEmailRoute({ navigation }: any) {
  return (
    <ForgotPasswordEmailScreen
      onNext={() => navigation.navigate('forgotOtp')}
      onBackWeb={() => navigation.goBack()}
    />
  );
}

function ForgotOtpRoute({ navigation }: any) {
  return (
    <ForgotPasswordOtpScreen
      onNext={() => navigation.navigate('forgotReset')}
      onBack={() => navigation.goBack()}
    />
  );
}

function ForgotResetRoute({ navigation }: any) {
  return (
    <ForgotPasswordResetScreen
      onSubmit={() => navigation.navigate('login')}
      onBack={() => navigation.goBack()}
    />
  );
}

/* ===== APP ===== */

import { ThemeProvider } from '@/src/context/ThemeContext';
import { LanguageProvider } from '@/src/context/LanguageContext';
import MessageNotificationListener from '@/src/components/MessageNotificationListener';
import { useEffect } from 'react';
import { configureGoogleSignIn } from '@/src/services/googleSignIn';

export default function App() {
  // Configure Google Sign-In on app start
  useEffect(() => {
    configureGoogleSignIn();
  }, []);
  const linking = {
    prefixes: ['/'],
    config: {
      screens: {
        welcome: '',
        home: 'home',
        roleSelection: 'signup-roles',
        onboarding: 'onboarding',
        login: 'login',
        register: 'register',
        forgotEmail: 'forgot-password',
        forgotOtp: 'forgot-password-otp',
        forgotReset: 'forgot-password-reset',
        dashboard: 'dashboard',
        siteVisit: 'site-visit',
        profile: 'profile', // Ensure profile route is correct in config if needed, it was already there
        notification: 'notification',
        missedCall: 'missed-call',
        inventories: 'inventories',
        inventriesDetails: 'inventries-details',
        openTask: 'open-task',
        closedTask: 'closed-task',
        leads: 'leads',
        deals: 'deals',
        wonDeals: 'deals/won',
        lostDeals: 'deals/lost',
        reopenRequests: 'deals/reopen-requests',
        unitReleaseRequests: 'deals/unit-release-requests',
        confirmUnit: 'confirm-unit',
        createLead: 'create-lead',
        leadDetails: 'lead-details',
        dealDetails: 'deal-details', // New
        createTask: 'create-task',
        teamManagement: 'team-management',
        propertyDetails: 'property-details',
        supportHelp: 'support-help',
        feedback: 'feedback',
        subscriptionPlans: 'subscription-plans',
        checkout: 'checkout',
        performanceAnalytics: 'performance-analytics',
        transactionHistory: 'transaction-history',
        paymentRequests: 'payment-requests',
        payoutSettings: 'payout-settings',
      },
    },
  };

  return (
    <ThemeProvider>
      <LanguageProvider>
        <NavigationContainer linking={linking}>
          <MessageNotificationListener />
          <Stack.Navigator
            initialRouteName="welcome"
            screenOptions={{ headerShown: false }}
          >
            <Stack.Screen name="welcome" component={WelcomeScreen} />
            <Stack.Screen name="home" component={ClientDrawerNavigator} />
            <Stack.Screen name="roleSelection" component={RoleSelectionScreen} />
            <Stack.Screen name="onboarding" component={OnboardingScreen} />
            <Stack.Screen name="addProperty" component={AddPropertyScreen} />

            {/* AUTH */}
            <Stack.Screen name="login" component={LoginRoute} />
            <Stack.Screen name="register" component={RegisterRoute} />
            <Stack.Screen name="forgotEmail" component={ForgotEmailRoute} />
            <Stack.Screen name="forgotOtp" component={ForgotOtpRoute} />
            <Stack.Screen name="forgotReset" component={ForgotResetRoute} />

          {/* APP */}
          <Stack.Screen name="dashboard" component={DrawerNavigator} />
          <Stack.Screen name="profile" component={ProfileSettingScreen} />
          <Stack.Screen name="notification" component={NotificationScreen} />
          <Stack.Screen name="missedCall" component={MissedCallScreen} />
          <Stack.Screen name="siteVisit" component={SiteVisitScreen} />
          <Stack.Screen name="inventories" component={InventoriesScreen} />
          <Stack.Screen
            name="inventriesDetails"
            component={InventriesDetailsScreen}
          />
          <Stack.Screen name="openTask" component={OpenTaskScreen} />
          <Stack.Screen name="closedTask" component={OpenTaskScreen} initialParams={{ taskStatus: 'Closed' }} />
          <Stack.Screen name="leads" component={LeadsScreen} />
          <Stack.Screen name="deals" component={DealsScreen} />
          <Stack.Screen name="wonDeals" component={DealsScreen} initialParams={{ initialTab: 'won' }} />
          <Stack.Screen name="lostDeals" component={DealsScreen} initialParams={{ initialTab: 'lost' }} />
          <Stack.Screen name="reopenRequests" component={DealsScreen} initialParams={{ initialTab: 'reopen' }} />
          <Stack.Screen name="unitReleaseRequests" component={DealsScreen} initialParams={{ initialTab: 'unitRelease' }} />
          <Stack.Screen name="createLead" component={CreateLeadScreen} />
          <Stack.Screen name="leadDetails" component={LeadDetailsScreen} />
          <Stack.Screen name="dealDetails" component={DealDetailsScreen} />
          <Stack.Screen name="confirmUnit" component={ConfirmUnitScreen} />
          <Stack.Screen name="createTask" component={CreateTaskScreen} />
          <Stack.Screen name="teamManagement" component={TeamManagementScreen} />
          <Stack.Screen name="searchProperties" component={SearchPropertiesScreen} />
          <Stack.Screen name="savedProperties" component={SavedPropertiesScreen} />
          <Stack.Screen name="inquiries" component={InquiriesScreen} />
          <Stack.Screen name="editProfile" component={EditProfileScreen} />
          <Stack.Screen name="chatDetail" component={ChatDetailScreen} />
          <Stack.Screen name="myListings" component={MyListingsScreen} />
          <Stack.Screen name="propertyDetails" component={PropertyDetailsScreen} />
          <Stack.Screen name="supportHelp" component={SupportHelpScreen} />
          <Stack.Screen name="feedback" component={FeedbackScreen} />
          <Stack.Screen name="subscriptionPlans" component={SubscriptionPlansScreen} />
          <Stack.Screen name="checkout" component={CheckoutScreen} />
          <Stack.Screen name="performanceAnalytics" component={PerformanceAnalyticsScreen} />
          <Stack.Screen name="transactionHistory" component={TransactionHistoryScreen} />
          <Stack.Screen name="paymentRequests" component={PaymentRequestsScreen} />
          <Stack.Screen name="payoutSettings" component={PayoutSettingsScreen} />

          {/* HRMS */}
          <Stack.Screen name="hrmsDashboard" component={HrmsDashboardScreen} />
          <Stack.Screen name="hrmsAttendance" component={AttendanceScreen} />
          <Stack.Screen name="hrmsLeaves" component={LeavesScreen} />
          <Stack.Screen name="hrmsPerformance" component={PerformanceScreen} />
          <Stack.Screen name="hrmsTasks" component={HrmsTasksScreen} />
          <Stack.Screen name="hrmsDocuments" component={DocumentsScreen} />
          <Stack.Screen name="hrmsPayslips" component={PayslipsScreen} />
          <Stack.Screen name="hrmsTeam" component={TeamHrmsScreen} />
        </Stack.Navigator>
      </NavigationContainer>
      </LanguageProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
