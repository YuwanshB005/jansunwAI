import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import SessionProvider from "./app/SessionProvider";
import AppShell from "./app/AppShell";
import RequireLogin from "./app/RequireLogin";
import LandingPage from "./pages/LandingPage";
import LoginForm from "./components/login";
import SignupForm from "./components/SignUp";
import GrievanceForm from "./components/GrievanceForm";
import FAQPage from "./components/FAQPage";
import Complaints from "./components/Complaints";
import Contact from "./components/Contact";
import HowItWorks from "./components/HowItWorks";
import Status from "./components/Status";
import Home from "./components/Home";
import AccountDetails from "./components/AccountDetails";
import ProfilePage from "./components/ProfilePage";
import ChangePassword from "./components/ChangePassword";
import Chatbot from "./components/Chatbot";

// Links shared before the redesign keep working.
import CasePage from "./components/CasePage";

function LegacyFormRedirect() {
  const { department } = useParams();
  return <Navigate to={`/file/${encodeURIComponent(department)}`} replace />;
}

function App() {
  return (
    <SessionProvider>
      <Toaster position="top-center" toastOptions={{ style: { fontFamily: "inherit", borderRadius: 12 } }} />
      <Routes>
        <Route path="/login" element={<LoginForm />} />
        <Route path="/signup" element={<SignupForm />} />
        <Route element={<AppShell />}>
          <Route index element={<LandingPage />} />
          <Route path="file" element={<Complaints />} />
          <Route path="file/:department" element={<GrievanceForm />} />
          <Route path="track" element={<Status />} />
          <Route path="assistant" element={<RequireLogin what="use the assistant"><Chatbot /></RequireLogin>} />
          <Route path="account" element={<RequireLogin what="see your grievances"><Home /></RequireLogin>} />
          <Route path="account/grievances/:code" element={<RequireLogin what="view this grievance"><CasePage /></RequireLogin>} />
          <Route path="account/details" element={<RequireLogin what="see your details"><AccountDetails /></RequireLogin>} />
          <Route path="account/profile" element={<RequireLogin what="edit your profile"><ProfilePage /></RequireLogin>} />
          <Route path="account/password" element={<RequireLogin what="change your password"><ChangePassword /></RequireLogin>} />
          <Route path="how-it-works" element={<HowItWorks />} />
          <Route path="help" element={<FAQPage />} />
          <Route path="contact" element={<Contact />} />

          <Route path="homepage" element={<Navigate to="/account" replace />} />
          <Route path="homepage/complaints" element={<Navigate to="/file" replace />} />
          <Route path="complaints" element={<Navigate to="/file" replace />} />
          <Route path="grievance-form/:department" element={<LegacyFormRedirect />} />
          <Route path="status" element={<Navigate to="/track" replace />} />
          <Route path="homepage/status" element={<Navigate to="/track" replace />} />
          <Route path="faqs" element={<Navigate to="/help" replace />} />
          <Route path="homepage/contact" element={<Navigate to="/contact" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </SessionProvider>
  );
}

export default App;
