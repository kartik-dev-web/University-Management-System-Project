import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useLogin } from "@workspace/api-client-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function Login() {
  const [_, setLocation] = useLocation();
  const { login } = useAuth();
  const { toast } = useToast();
  const loginMutation = useLogin();

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = (data: LoginFormValues) => {
    loginMutation.mutate(
      { data },
      {
        onSuccess: (res) => {
          login(res.token);
          toast({
            title: "Welcome back",
            description: `Logged in as ${res.user.role}`,
          });
          
          if (res.user.role === "admin") setLocation("/admin");
          else if (res.user.role === "faculty") setLocation("/faculty");
          else setLocation("/student");
        },
        onError: () => {
          toast({
            title: "Login failed",
            description: "Invalid credentials. Please try again.",
            variant: "destructive",
          });
        },
      }
    );
  };

  const fillDemo = (role: "admin" | "faculty" | "student") => {
    form.setValue("email", `${role}@university.edu`);
    form.setValue("password", `${role.charAt(0).toUpperCase() + role.slice(1)}@123`);
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background">
      <div className="w-full md:w-1/2 flex items-center justify-center p-8 border-r border-border bg-card/50">
        <Card className="w-full max-w-md border-none shadow-none bg-transparent">
          <CardHeader className="px-0 pt-0">
            <div className="flex items-center gap-2 mb-6">
              <div className="h-8 w-8 bg-primary rounded-md flex items-center justify-center text-primary-foreground font-bold text-xl">
                U
              </div>
              <span className="font-semibold text-lg tracking-tight">University Portal</span>
            </div>
            <CardTitle className="text-2xl font-bold">Sign in to your account</CardTitle>
            <CardDescription>
              Enter your institutional email and password to access the portal.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email Address</FormLabel>
                      <FormControl>
                        <Input placeholder="name@university.edu" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Password</FormLabel>
                      <FormControl>
                        <Input type="password" placeholder="••••••••" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" className="w-full" disabled={loginMutation.isPending}>
                  {loginMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Sign In
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>

      <div className="w-full md:w-1/2 flex items-center justify-center p-8 bg-muted/30">
        <div className="max-w-md w-full space-y-6">
          <div>
            <h3 className="text-lg font-medium">Demo Access</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Select a role below to automatically fill in demo credentials.
            </p>
          </div>
          
          <div className="grid gap-3">
            <Button variant="outline" className="justify-start h-auto py-3 px-4" onClick={() => fillDemo("admin")}>
              <div className="flex flex-col items-start text-left">
                <span className="font-semibold">Administrator</span>
                <span className="text-xs text-muted-foreground font-normal">admin@university.edu</span>
              </div>
            </Button>
            <Button variant="outline" className="justify-start h-auto py-3 px-4" onClick={() => fillDemo("faculty")}>
              <div className="flex flex-col items-start text-left">
                <span className="font-semibold">Faculty Member</span>
                <span className="text-xs text-muted-foreground font-normal">faculty@university.edu</span>
              </div>
            </Button>
            <Button variant="outline" className="justify-start h-auto py-3 px-4" onClick={() => fillDemo("student")}>
              <div className="flex flex-col items-start text-left">
                <span className="font-semibold">Student</span>
                <span className="text-xs text-muted-foreground font-normal">student@university.edu</span>
              </div>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
