import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "react-toastify";

const INPUT_CLASS = `mt-1 block w-full p-3 border border-gray-300 rounded-md shadow-sm
  focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200`;
const GENDERS = ["Male", "Female", "Transgender"];
const EMPTY = { name: "", gender: "", state: "", district: "", pincode: "", address: "", mobile: "" };

const ProfilePage = ({ setActivePage }) => {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  // Start from the saved profile so a save never blanks anything.
  useEffect(() => {
    let active = true;
    fetch("/api/local/user/username", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : Promise.reject(response)))
      .then((user) => {
        if (!active) return;
        setForm({
          name: user.name || "",
          gender: user.gender || "",
          state: user.state || "",
          district: user.city || "",
          pincode: user.pincode ? String(user.pincode) : "",
          address: user.address || "",
          mobile: user.phone ? String(user.phone) : "",
        });
      })
      .catch(() => { if (active) setError("Could not load your profile. Please log in again."); });
    return () => { active = false; };
  }, []);

  const update = (field) => (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }));

  async function handleSaveProfile(event) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const response = await fetch("/api/local/user/profileUpdate", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (response.status === 200) {
        toast.success("Profile updated", { position: "top-center", autoClose: 3000 });
        setActivePage("home");
      } else {
        const result = await response.json().catch(() => ({}));
        setError(result.message || "Could not update your profile.");
      }
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 to-blue-100 flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 50 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="max-w-3xl w-full bg-white/80 backdrop-blur-sm border border-gray-200 shadow-2xl rounded-2xl p-8"
      >
        <motion.h2
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="text-4xl font-bold text-gray-800 mb-8 text-center"
        >
          Profile Information
        </motion.h2>

        {error && <p role="alert" className="text-red-600 text-sm text-center mb-4">{error}</p>}

        <form className="space-y-6" onSubmit={handleSaveProfile}>
          {/* Name */}
          <div className="grid grid-cols-1 md:grid-cols-1 gap-6">
            <div>
              <label htmlFor="name" className="block text-sm font-semibold text-gray-700">Name *</label>
              <input type="text" id="name" name="name" value={form.name} onChange={update("name")}
                className={INPUT_CLASS} required />
            </div>
          </div>

          {/* Gender, State, District */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label htmlFor="gender" className="block text-sm font-semibold text-gray-700">Gender *</label>
              <select id="gender" name="gender" value={form.gender} onChange={update("gender")} className={INPUT_CLASS} required>
                <option value="" disabled>Select</option>
                {GENDERS.map((gender) => <option key={gender} value={gender}>{gender}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="state" className="block text-sm font-semibold text-gray-700">State *</label>
              <input type="text" id="state" name="state" value={form.state} onChange={update("state")}
                className={INPUT_CLASS} required />
            </div>
            <div>
              <label htmlFor="district" className="block text-sm font-semibold text-gray-700">District *</label>
              <input type="text" id="district" name="district" value={form.district} onChange={update("district")}
                className={INPUT_CLASS} required />
            </div>
          </div>

          {/* Pincode & Address */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label htmlFor="pincode" className="block text-sm font-semibold text-gray-700">Pincode</label>
              <input type="text" id="pincode" name="pincode" value={form.pincode} onChange={update("pincode")}
                inputMode="numeric" pattern="[0-9]{6}" maxLength={6} title="6-digit pincode" className={INPUT_CLASS} />
            </div>
            <div>
              <label htmlFor="address" className="block text-sm font-semibold text-gray-700">Address *</label>
              <input type="text" id="address" name="address" value={form.address} onChange={update("address")}
                className={INPUT_CLASS} required />
            </div>
          </div>

          {/* Mobile Number */}
          <div className="grid grid-cols-1 md:grid-cols-1 gap-6">
            <div>
              <label htmlFor="mobile" className="block text-sm font-semibold text-gray-700">Mobile Number *</label>
              <input type="tel" id="mobile" name="mobile" value={form.mobile} onChange={update("mobile")}
                pattern="\+?[0-9]{7,15}" title="Mobile number, digits only" className={INPUT_CLASS} required />
            </div>
          </div>

          {/* Submit Button */}
          <div className="flex justify-center mt-8">
            <motion.button
              type="submit"
              disabled={saving}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="px-6 py-3 font-medium rounded-lg
                         bg-gradient-to-r from-blue-600 to-indigo-600 text-white
                         hover:from-blue-700 hover:to-indigo-700 transition-all duration-300 shadow-md hover:shadow-lg"
            >
              Save Profile
            </motion.button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export default ProfilePage;
