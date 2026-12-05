import { useEffect } from "react";

// Components
import Footer from "../components/Footer";
import Features from "../components/Features";
import Services from "../components/Services";
import OnlineServices from "../components/OnlineServices";
import HeroSection from "../components/HeroSection";
import { toast, ToastContainer } from "react-toastify";

const LandingPage = () => {
    useEffect(() => {
      if (localStorage.getItem("showSignedOutToast") === "true") {
        localStorage.removeItem("showSignedOutToast");
        toast.success("Signed Out Successfully!", { position: "top-center", autoClose: 3000 });
      }
  }, []);

  useEffect(() => {
    document.body.style.overflowX = "hidden"; // Prevent horizontal scrolling
    return () => {
      document.body.style.overflowX = "auto"; // Re-enable scrolling when component unmounts
    };
  }, []);


  return (
    <div className="overflow-x-hidden w-full">
      <ToastContainer autoClose={3000} position="top-center" />
      {/* Navbar */}
      {/* <Navbar /> */}
      {/* Hero Section with Sliding Background */}
      <HeroSection />
      {/* Features Section */}
      <Features />
      {/* Services Section */}
      <Services />
      {/* Online Services Section with Framer Motion Animations */}
      <OnlineServices />
      {/* Footer */}
      <Footer />
    </div>
  );
};

export default LandingPage;
