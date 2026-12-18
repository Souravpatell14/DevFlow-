import { ArrowLeft, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface ModulePlaceholderPageProps {
  title: string;
  description: string;
}

export function ModulePlaceholderPage({ title, description }: ModulePlaceholderPageProps) {
  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#F4F5F7]">{title}</h2>
            <Badge variant="primary">Planned Module</Badge>
          </div>
          <p className="mt-1 text-sm text-[#A1A7B5]">{description}</p>
        </div>

        <Button variant="secondary" size="sm" asChild className="self-start sm:self-auto">
          <Link to="/dashboard">
            <ArrowLeft />
            <span>Back to Dashboard</span>
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#6366F1]" strokeWidth={1.75} />
            <CardTitle>{title} Workspace</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-[#A1A7B5]">
            This module is scheduled for an upcoming DevFlow implementation step. Your
            navigation shell and dashboard remain active.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
