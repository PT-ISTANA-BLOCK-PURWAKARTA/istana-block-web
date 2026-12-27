import { TeamChat } from "@/components/team/TeamChat";
import { requireUser } from "@/lib/auth";
import { canCreateGroup } from "@/lib/team/core";
import { teamPeople, teamRoomsOf } from "@/lib/team/server";

export default async function PesanPage() {
  const me = await requireUser();
  const [people, rooms] = await Promise.all([teamPeople(), teamRoomsOf(me.id)]);
  return <TeamChat me={{ id: me.id, owner: me.roles.includes("owner"), canGroup: canCreateGroup(me.roles) }} people={people} initialRooms={rooms} />;
}
