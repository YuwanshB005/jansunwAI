import { Link, useNavigate } from "react-router-dom";
import { Home, BarChart3, Users, Mail, Bot } from "lucide-react";
import { clearStaffChats } from "../utilities/chat-storage"; // Importing Lucide icons

const Sidebar = ({ staff }) => {
  const navigate = useNavigate();

  const logout = async () => {
    await fetch("/api/local/staff/logout", { method: "POST", credentials: "include" }).catch(() => {});
    clearStaffChats();
    navigate("/login", { replace: true });
  };

  const menuItems = [
    { name: "Grievances", path: "/clients", icon: <Home size={20} /> },
    { name: "Insights", path: "/quotes", icon: <BarChart3 size={20} /> },
    { name: "Ask AI", path: "/ask-ai", icon: <Bot size={20} /> },
    ...(staff?.canManageStaff ? [
      { name: "Staff", path: "/staff", icon: <Users size={20} /> },
      { name: "Messages", path: "/messages", icon: <Mail size={20} /> },
    ] : []),
  ];

  return (
    <div className="w-64 h-screen bg-gradient-to-b from-green-900 to-green-700 text-white flex flex-col shadow-xl">
      {/* Logo/Header */}
      <h1 className="text-2xl font-bold p-6 tracking-wide text-center border-b border-green-600">
        जनसुनवाई - समाधान
      </h1>

      {/* Navigation Links */}
      <ul className="flex-1 mt-4">
        {menuItems.map((item) => (
          <li key={item.path} className="group">
            <Link
              to={item.path}
              className="flex items-center space-x-3 p-4 transition-all hover:bg-green-800 hover:scale-105"
            >
              {item.icon}
              <span className="text-lg">{item.name}</span>
            </Link>
          </li>
        ))}
      </ul>

      {/* Logout Button */}
      <div className="p-4 border-t border-green-600">
        <button onClick={logout} className="w-full cursor-pointer py-2 px-4 bg-red-600 hover:bg-red-700 rounded-lg text-white font-semibold transition-all">
          Logout
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
