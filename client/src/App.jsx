import './App.css';
import LandingPage from './pages/LandingPage';
import HomePage from './pages/HomePage';
import { Routes, Route, useLocation } from 'react-router-dom';
import LoginForm from './components/login';
import SignupForm from './components/SignUp';
import Navbar from './components/Navbar';
import GrievanceForm from './components/GrievanceForm';
import Home from "./components/Home";
import FAQPage from "./components/FAQPage";
import Complaints from "./components/Complaints";
import Contact from "./components/Contact";
import HowItWorks from "./components/HowItWorks";
import Header from './components/Header';

// Pages with the public navigation bar; the rest use the logged-in header.
const PUBLIC_PAGES = ["/", "/complaints", "/faqs", "/contact", "/how-it-works"];

function App() {
  const location = useLocation();
  const showNavbar = PUBLIC_PAGES.includes(location.pathname);

  return (
    <div>
      {showNavbar ? <Navbar /> : <Header />}
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/homepage" element={<HomePage />} />
        <Route path='/login' element={<LoginForm />} />
        <Route path='/signup' element={<SignupForm />} />
        <Route path='/grievance-form/:department' element={<GrievanceForm />} />
        <Route path="/faqs" element={<FAQPage />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/complaints" element={<Complaints />} />
        <Route path="/contact" element={<Contact />} />
        <Route path='/status' element={<Home />} />
        <Route path="/homepage/complaints" element={<Complaints />} />
        <Route path="/homepage/contact" element={<Contact />} />
        <Route path="/homepage/status" element={<Home />} />
      </Routes>
    </div>
  );
}

export default App;
