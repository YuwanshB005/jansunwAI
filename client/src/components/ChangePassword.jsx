import { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff, CheckCircle, Lock } from "lucide-react";

const MIN_PASSWORD = 8;

function PasswordField({ label, value, onChange, placeholder, visible, onToggle, valid, autoComplete }) {
  return (
    <div>
      <label className="text-sm font-semibold text-gray-600">{label}</label>
      <div className="flex items-center border rounded-lg p-2 mt-1 bg-gray-100 focus-within:ring-2 focus-within:ring-indigo-400">
        <input
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent outline-none px-2"
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-label={label}
          required
        />
        {valid && <CheckCircle className="text-green-500 mr-3" size={20} />}
        <button
          type="button"
          onClick={onToggle}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="text-gray-500 hover:text-gray-700"
        >
          {visible ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>
    </div>
  );
}

const ChangePassword = () => {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [visible, setVisible] = useState({ current: false, new: false, confirm: false });
  const [errorMessage, setErrorMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const toggle = (field) => setVisible((previous) => ({ ...previous, [field]: !previous[field] }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (newPassword.length < MIN_PASSWORD) {
      setErrorMessage(`The new password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("Passwords do not match!");
      return;
    }
    setErrorMessage(null);
    setSaving(true);
    try {
      const response = await fetch("/api/local/user/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErrorMessage(result.message || "Could not change your password. Please try again.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      alert("Password changed successfully!");
    } catch {
      setErrorMessage("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className=" min-h-[80vh] bg-gradient-to-br from-blue-50 to-blue-100 flex items-center justify-center p-6">
      <div className="max-w-6xl w-full grid grid-cols-1 md:grid-cols-2 gap-8 bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Left Side - Image */}
        <div className="hidden md:block">
          <img
            src="/images/password-bg.png"
            alt="Secure Password"
            className="w-full h-full object-cover"
          />
        </div>

        {/* Right Side - Form */}
        <div className="bg-gradient-to-br from-white to-gray-100 p-8 rounded-xl shadow-lg flex flex-col justify-center">
          {/* Title */}
          <div className="text-center mb-6">
            <Lock className="mx-auto text-blue-600" size={50} />
            <h2 className="text-2xl font-bold text-gray-800">Change Password</h2>
            <p className="text-gray-500 mt-1">Set a strong new password.</p>
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div role="alert" className="bg-red-100 text-red-700 p-3 rounded-md text-center mb-4 font-semibold">
              {errorMessage}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-6">
            <PasswordField
              label="Current Password"
              value={currentPassword}
              onChange={setCurrentPassword}
              placeholder="Enter current password"
              visible={visible.current}
              onToggle={() => toggle("current")}
              autoComplete="current-password"
            />
            <PasswordField
              label="New Password"
              value={newPassword}
              onChange={setNewPassword}
              placeholder="Enter new password"
              visible={visible.new}
              onToggle={() => toggle("new")}
              valid={newPassword.length >= MIN_PASSWORD}
              autoComplete="new-password"
            />
            <PasswordField
              label="Confirm Password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              placeholder="Re-enter password"
              visible={visible.confirm}
              onToggle={() => toggle("confirm")}
              valid={Boolean(confirmPassword) && newPassword === confirmPassword}
              autoComplete="new-password"
            />

            {/* Submit Button */}
            <button
              type="submit"
              disabled={saving}
              className="w-full bg-gradient-to-r from-[#ffb703] to-[#fb8500] text-white py-3 rounded-full font-semibold shadow-md hover:shadow-lg transition-all duration-300"
            >
              Change Password ➜
            </button>

            {/* Links */}
            <div className="text-center mt-4 text-sm text-gray-600">
              <Link to="/homepage/contact" className="hover:text-indigo-700 transition">
                Need Help?
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ChangePassword;
