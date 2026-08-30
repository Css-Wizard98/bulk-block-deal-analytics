import { useState } from 'react';
import { Button, message } from 'antd';
import { apiClient } from '../api/client';
import type { Investor } from '../api/types';

export interface FollowButtonProps {
  investor: Investor;
  onChange: (updated: Investor) => void;
}

/**
 * Follow/unfollow control (PRD §11 Investor Page), calling the locked
 * `POST /investors/{id}/follow` / `DELETE /investors/{id}/follow`
 * endpoints (docs/contracts/openapi.yaml) via the generated client.
 */
export function FollowButton({ investor, onChange }: FollowButtonProps) {
  const [loading, setLoading] = useState(false);

  const toggle = async () => {
    setLoading(true);
    try {
      if (investor.isFollowed) {
        const { data, error } = await apiClient.DELETE('/investors/{id}/follow', {
          params: { path: { id: investor.id } },
        });
        if (error) throw new Error(error.error);
        if (data) onChange(data);
      } else {
        const { data, error } = await apiClient.POST('/investors/{id}/follow', {
          params: { path: { id: investor.id } },
        });
        if (error) throw new Error(error.error);
        if (data) onChange(data);
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Failed to update follow status');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button type={investor.isFollowed ? 'default' : 'primary'} loading={loading} onClick={toggle}>
      {investor.isFollowed ? 'Unfollow' : 'Follow'}
    </Button>
  );
}
