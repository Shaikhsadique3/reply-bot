import React from "react";
import { Link, useLocation } from "wouter";
import { Activity, Settings, Terminal, ShieldAlert, MessagesSquare, Package } from "lucide-react";
import { cn } from "@/lib/utils";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  const navItems = [
    { name: "Dashboard", href: "/", icon: Activity },
    { name: "Conversations", href: "/conversations", icon: MessagesSquare },
    { name: "My Product", href: "/my-product", icon: Package },
    { name: "Account Setup", href: "/setup", icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row relative z-10">
      {/* Background Image Elements */}
      <div className="fixed inset-0 z-[-1] pointer-events-none opacity-40 mix-blend-screen">
        <img 
          src={`${import.meta.env.BASE_URL}images/tech-bg.png`} 
          alt="" 
          className="w-full h-full object-cover"
        />
      </div>
      
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-card/50 backdrop-blur-xl border-b md:border-b-0 md:border-r border-border p-6 flex flex-col shadow-2xl">
        <div className="flex items-center gap-3 mb-10">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg shadow-primary/20">
            <Terminal className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-display font-bold text-lg leading-tight text-foreground">X Engine</h1>
            <p className="text-xs text-muted-foreground font-mono">v1.0.0-beta</p>
          </div>
        </div>

        <nav className="space-y-2 flex-1">
          {navItems.map((item) => {
            const isActive = location === item.href;
            return (
              <Link 
                key={item.href} 
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-all duration-200",
                  isActive 
                    ? "bg-primary/10 text-primary border border-primary/20 shadow-sm" 
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground border border-transparent"
                )}
              >
                <item.icon className="w-5 h-5" />
                {item.name}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto pt-6 border-t border-border">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldAlert className="w-4 h-4" />
            <span>Encrypted Session</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 lg:p-10 overflow-y-auto h-screen relative">
        <div className="max-w-6xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
