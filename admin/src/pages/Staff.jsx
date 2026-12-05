import { useCallback, useEffect, useState } from "react";

const INPUT = "w-full p-3 text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-800";
const EMPTY = { name: "", email: "", department: "", password: "" };
const MIN_PASSWORD = 10;

async function send(url, method, body) {
  const response = await fetch(url, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "The request failed.");
  return result;
}

// Staff accounts (all-department administrators only).
const Staff = () => {
  const [staff, setStaff] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    fetch("/api/local/staff", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : Promise.reject(response)))
      .then(setStaff)
      .catch(() => setError("Could not load staff accounts."));
  }, []);

  useEffect(() => {
    load();
    fetch("/api/local/departments")
      .then((response) => (response.ok ? response.json() : []))
      .then(setDepartments)
      .catch(() => setDepartments([]));
  }, [load]);

  const update = (field) => (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }));

  const addStaff = async (event) => {
    event.preventDefault();
    setError(null);
    try {
      await send("/api/local/staff", "POST", form);
      setForm(EMPTY);
      load();
    } catch (failure) {
      setError(failure.message);
    }
  };

  const setActive = async (member, active) => {
    if (!active && !window.confirm(`Deactivate ${member.name}? They will be signed out and unable to log in.`)) return;
    try {
      await send(`/api/local/staff/${member._id}`, "PATCH", { active });
      load();
    } catch (failure) {
      alert(failure.message);
    }
  };

  const resetPassword = async (member) => {
    const password = window.prompt(`New password for ${member.name} (at least ${MIN_PASSWORD} characters):`);
    if (!password) return;
    try {
      await send(`/api/local/staff/${member._id}`, "PATCH", { password });
      alert(`Password updated for ${member.name}.`);
    } catch (failure) {
      alert(failure.message);
    }
  };

  return (
    <div className="container mx-auto px-4">
      <h2 className="text-3xl font-bold text-gray-800 mb-6">👥 Staff</h2>

      <form onSubmit={addStaff} className="bg-white p-6 rounded-lg shadow-lg mb-6 grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
        <label className="text-sm font-medium text-gray-700">Name
          <input className={INPUT} value={form.name} onChange={update("name")} required maxLength={100} />
        </label>
        <label className="text-sm font-medium text-gray-700">Email
          <input className={INPUT} type="email" value={form.email} onChange={update("email")} required />
        </label>
        <label className="text-sm font-medium text-gray-700">Department
          <select className={INPUT} value={form.department} onChange={update("department")} required>
            <option value="">Choose</option>
            <option value="all">All departments (administrator)</option>
            {departments.map((department) => (
              <option key={department.key} value={department.key}>{department.name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">Password
          <input className={INPUT} type="password" value={form.password} onChange={update("password")}
            required minLength={MIN_PASSWORD} autoComplete="new-password" />
        </label>
        <button type="submit" className="bg-green-600 hover:bg-green-700 text-white px-4 py-3 rounded-lg font-semibold">
          Add staff
        </button>
      </form>
      {error && <p role="alert" className="text-red-600 mb-4">{error}</p>}

      <div className="overflow-x-auto bg-white shadow-lg rounded-lg">
        <table className="min-w-full border-collapse rounded-lg">
          <thead className="bg-gray-800 text-white">
            <tr>
              {["Name", "Email", "Department", "Status", "Actions"].map((header) => (
                <th key={header} className="py-3 px-4 text-left font-medium">{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {staff.map((member, index) => (
              <tr key={member._id} className={`border-b ${index % 2 === 0 ? "bg-gray-50" : "bg-white"}`}>
                <td className="py-3 px-4">{member.name}</td>
                <td className="py-3 px-4">{member.email}</td>
                <td className="py-3 px-4">{member.departmentName}</td>
                <td className="py-3 px-4">{member.active ? "Active" : "Deactivated"}</td>
                <td className="py-3 px-4 flex flex-wrap gap-2">
                  <button onClick={() => setActive(member, !member.active)}
                    className={`px-3 py-1 rounded text-white text-sm ${member.active ? "bg-red-600 hover:bg-red-700" : "bg-green-600 hover:bg-green-700"}`}>
                    {member.active ? "Deactivate" : "Activate"}
                  </button>
                  <button onClick={() => resetPassword(member)} className="px-3 py-1 rounded bg-gray-700 hover:bg-gray-800 text-white text-sm">
                    Reset password
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Staff;
