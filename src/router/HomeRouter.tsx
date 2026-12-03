import { Route, Routes } from "react-router-dom";
import { Dashboard } from "@/pages/Dashboard";
import { List } from "@/pages/List";
import { Analysis } from "@/pages/Analysis";
import { Profile } from "@/pages/Profile";
import { Page404 } from "@/pages/Page404";
import { Header } from "@/components/ui/layout/Header";
import { GuestBanner } from "@/components/ui/layout/GuestBanner";

export const HomeRouter = () => {
  return (
    <>
      <Header />
      <GuestBanner />
      <Routes>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/list" element={<List />} />
        <Route path="/analysis" element={<Analysis />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="*" element={<Page404 />} />
      </Routes>
    </>
  );
};
