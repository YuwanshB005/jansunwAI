import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import toast, { Toaster } from "react-hot-toast"; // For notifications
import { clearChat } from "../utilities/chat-storage";

const GrievanceForm = () => {
  const { department } = useParams();
  const [category, setCategory] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const [description, setDescription] = useState("");
  const [remarks, setRemarks] = useState("");
  const [file, setFile] = useState(null);
  const [categories, setCategories] = useState({});
  const [submitting, setSubmitting] = useState(false);
  // null while checking the session; then the logged-in citizen.
  const [account, setAccount] = useState(null);
  const navigate = useNavigate();

  // Filing needs an account: send visitors to the login page first, and show
  // logged-in citizens which account the grievance will be filed under.
  useEffect(() => {
    let active = true;
    fetch("/api/local/user/username", { credentials: "include" })
      .then(async (response) => {
        if (!active) return;
        if (response.status === 401) return navigate("/login");
        setAccount(response.ok ? await response.json() : {});
      })
      // The server still refuses unauthenticated submissions.
      .catch(() => { if (active) setAccount({}); });
    return () => { active = false; };
  }, [navigate]);

  async function logOut() {
    await fetch("/api/local/user/logout", { credentials: "include" }).catch(() => {});
    clearChat();
    navigate("/login");
  }

  // Each department has its own categories and subcategories.
  useEffect(() => {
    let active = true;
    fetch("/api/local/departments")
      .then((response) => (response.ok ? response.json() : []))
      .then((departments) => {
        if (active) setCategories(departments.find((d) => d.name === department)?.categories || {});
      })
      .catch(() => { if (active) setCategories({}); });
    return () => { active = false; };
  }, [department]);

  const handleFileChange = (e) => {
    setFile(e.target.files[0]); // Store selected file
  };

  async function handleSubmit(e) {
    e.preventDefault();

    setSubmitting(true);
    try {
      // Step 1: Upload the supporting PDF, if one was chosen
      let fileName;
      if (file) {
        const upload = new FormData();
        upload.append("file", file);
        const uploadResponse = await fetch("/api/local/upload", {
          method: "POST",
          body: upload,
          credentials: "include",
        });
        const uploadResult = await uploadResponse.json().catch(() => ({}));
        if (uploadResponse.status === 401) {
          navigate("/login");
          return;
        }
        if (uploadResponse.status !== 201) {
          toast.error(uploadResult.error || "Failed to upload document");
          return;
        }
        fileName = uploadResult.filename;
      }

      // Step 2: Submit the grievance (the server flags possible spam for review)
      const response = await fetch("/api/local/grievance", {
        method: "POST",
        body: JSON.stringify({
          department,
          category,
          subcategory,
          description,
          remarks,
          fileName,
        }),
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
      });

      if (response.status === 201) {
        toast.success("Grievance submitted successfully!");
        setTimeout(() => {
          navigate("/homepage");
        }, 1000);
      } else if (response.status === 401) {
        navigate("/login");
      } else {
        const result = await response.json().catch(() => ({}));
        toast.error(result.error || "Failed to submit grievance");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to submit grievance");
    } finally {
      setSubmitting(false);
    }
  }

  const mainCategories = Object.keys(categories);

  return (
    <div className="min-h-screen flex">
      {/* Left Side - Background Image */}
      <Toaster />

      <div
        className="w-1/2 bg-cover bg-center"
        style={{ backgroundImage: "url('/images/bgg.jpg')" }}
      ></div>

      {/* Right Side - Animated Form */}
      <motion.div
        initial={{ x: "100%", opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 120, damping: 15 }}
        className="w-1/2 flex items-center justify-start p-12"
      >
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-3xl p-6 bg-white shadow-2xl rounded-xl transition-all duration-300 ease-in-out"
          style={{ boxShadow: "0px 10px 30px rgba(0, 0, 0, 0.3)" }}
        >
          <h1 className="text-3xl font-bold text-center text-gray-800 mb-6">
            Submit Your Grievance
          </h1>

          {account?.email && (
            <p className="text-center text-gray-600 mb-6">
              Filing as <span className="font-semibold">{account.name}</span> ({account.email}).{" "}
              <button type="button" onClick={logOut} className="text-blue-700 underline">
                Not you? Log out
              </button>
            </p>
          )}

          {/* Department Name (Read-only) */}
          <div className="mb-6">
            <label className="block text-lg font-semibold text-gray-700 mb-2">
              Department Name
            </label>
            <div className="bg-gray-200 border border-gray-300 rounded-lg px-4 py-3 text-gray-800">
              {department}
            </div>
          </div>

          {/* Main Category Dropdown */}
          <div className="mb-6">
            <label className="block text-lg font-semibold text-gray-700 mb-2">
              Main Category
            </label>
            <select
              value={category}
              onChange={(e) => { setCategory(e.target.value); setSubcategory(""); }}
              required
              className="w-full border border-gray-300 rounded-lg px-4 py-3 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="" disabled>
                Select a category
              </option>
              {mainCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Subcategory Dropdown */}
          <div className="mb-6">
            <label className="block text-lg font-semibold text-gray-700 mb-2">
              Subcategory
            </label>
            <select
              value={subcategory}
              onChange={(e) => setSubcategory(e.target.value)}
              required
              className="w-full border border-gray-300 rounded-lg px-4 py-3 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              disabled={!category}
            >
              <option value="" disabled>
                {category ? "Select a subcategory" : "Select a main category first"}
              </option>
              {category &&
                categories[category]?.map((subcat) => (
                  <option key={subcat} value={subcat}>
                    {subcat}
                  </option>
                ))}
            </select>
          </div>

          {/* Complaint */}
          <div className="mb-6">
            <label className="block text-lg font-semibold text-gray-700 mb-2">
              Complaint
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your issue..."
              rows="4"
              required
              className="w-full border border-gray-300 rounded-lg px-4 py-3 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Remarks */}
          <div className="mb-6">
            <label className="block text-lg font-semibold text-gray-700 mb-2">
              Remarks
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Any additional remarks"
              className="w-full border border-gray-300 rounded-lg px-4 py-3 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Upload PDF */}
          <div className="mb-6">
            <label className="block text-lg font-semibold text-gray-700 mb-2">
              Upload Supporting Document (PDF, up to 4 MB)
            </label>
            <input
              type="file"
              accept="application/pdf"
              onChange={handleFileChange}
              className="w-full border border-gray-300 rounded-lg px-4 py-3 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Submit Button */}
          <div className="flex justify-center">
            <button
              type="submit"
              disabled={submitting || !account}
              className=" w-[23vw] bg-gradient-to-r from-[#ffb703] to-[#fb8500] text-white px-6 py-3 text-white py-3 rounded-full font-semibold shadow-md hover:shadow-lg hover:cursor-pointer transition-all duration-300"
            >
              Submit Grievance
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export default GrievanceForm;
